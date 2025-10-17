document.addEventListener('DOMContentLoaded', () => {
  const totalEl = document.getElementById('total-sales');
  const spinner = document.getElementById('loading-spinner');
  const errorContainer = document.getElementById('error-container');

  const markdownOutput = document.getElementById('markdown-output');
  const markdownError = document.getElementById('markdown-error');

  if (!totalEl) {
    console.error('Required element #total-sales not found');
    return;
  }

  async function loadAndCompute() {
    try {
      const res = await fetch('./data.csv');
      if (!res.ok) throw new Error('Failed to fetch data.csv: ' + res.statusText);
      const text = await res.text();

      // Parse CSV using required method
      // text.split('\n').map(row => row.split(','))
      const parsed = text.split('\n').map(row => row.split(','));

      if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('CSV parsing produced no rows');

      // Assume first row is header. Extract rows after header.
      const dataRows = parsed.slice(1).filter(r => r && r.length >= 2 && r[0] !== '');

      // Sum the sales column (index 1)
      let total = 0;
      for (const row of dataRows) {
        // protect against malformed rows
        const raw = row[1];
        const value = parseFloat(raw);
        if (!isNaN(value)) {
          total += value;
        } else {
          // If sales field can't be parsed, warn but continue
          console.warn('Skipping invalid sales value:', raw);
        }
      }

      // Display raw total (do not format) so the exact floating representation is shown
      totalEl.textContent = String(total);
    } catch (err) {
      console.error(err);
      errorContainer.innerHTML = '<div class="alert alert-danger" role="alert">Error loading data: ' + (err.message || err) + '</div>';
      totalEl.textContent = 'N/A';
    } finally {
      if (spinner && spinner.parentNode) spinner.remove();
    }
  }

  // Simple Markdown to HTML converter using native JS (no external libraries)
  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
  }

  function processInline(text) {
    if (!text) return '';
    // Escape first
    let t = text;

    // Inline code: `code`
    t = t.replace(/`([^`]+)`/g, (m, p1) => '<code>' + escapeHtml(p1) + '</code>');

    // Bold: **text** (handle strong first)
    t = t.replace(/\*\*([^*]+)\*\*/g, (m, p1) => '<strong>' + escapeHtml(p1) + '</strong>');

    // Italic: *text*
    t = t.replace(/\*([^*]+)\*/g, (m, p1) => '<em>' + escapeHtml(p1) + '</em>');

    // Simple link [text](url)
    t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, p1, p2) => '<a href="' + escapeHtml(p2) + '">' + escapeHtml(p1) + '</a>');

    return t;
  }

  function markdownToHtml(md) {
    if (!md) return '';
    const lines = md.replace(/\r/g, '').split('\n');
    const out = [];
    let inCode = false;
    let codeLang = '';
    let codeBuffer = [];
    let inUl = false;
    let inOl = false;
    let inBlockquote = false;

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];

      // Handle fenced code blocks
      if (inCode) {
        if (line.trim().startsWith('```')) {
          // close code block
          const escaped = escapeHtml(codeBuffer.join('\n'));
          const langClass = codeLang ? ' class="language-' + escapeHtml(codeLang) + '"' : '';
          out.push('<pre><code' + langClass + '>' + escaped + '</code></pre>');
          inCode = false;
          codeLang = '';
          codeBuffer = [];
        } else {
          codeBuffer.push(line);
        }
        continue;
      }

      if (line.trim().startsWith('```')) {
        inCode = true;
        codeLang = line.trim().slice(3).trim();
        codeBuffer = [];
        continue;
      }

      // Empty line -> close lists/blockquote and add spacing
      if (line.trim() === '') {
        if (inUl) { out.push('</ul>'); inUl = false; }
        if (inOl) { out.push('</ol>'); inOl = false; }
        if (inBlockquote) { out.push('</blockquote>'); inBlockquote = false; }
        continue;
      }

      // Tables: detect header pipe and separator in next line
      const nextLine = lines[i + 1] || '';
      if (line.includes('|') && /^\s*\|?\s*[:-]+/.test(nextLine)) {
        // parse table header
        const headerCells = line.split('|').map(c => c.trim()).filter((c, idx, arr) => { return !(c === '' && (idx === 0 || idx === arr.length - 1)); });
        const rows = [];
        i += 1; // skip separator line
        // collect body rows
        while (i + 1 < lines.length && lines[i + 1].includes('|')) {
          i += 1;
          const row = lines[i].split('|').map(c => c.trim()).filter((c, idx, arr) => { return !(c === '' && (idx === 0 || idx === arr.length - 1)); });
          rows.push(row);
        }

        // build table HTML
        let tableHtml = '<table class="table">';
        tableHtml += '<thead><tr>' + headerCells.map(h => '<th>' + processInline(escapeHtml(h)) + '</th>').join('') + '</tr></thead>';
        if (rows.length > 0) {
          tableHtml += '<tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + processInline(escapeHtml(c)) + '</td>').join('') + '</tr>').join('') + '</tbody>';
        }
        tableHtml += '</table>';
        out.push(tableHtml);
        continue;
      }

      // Headings
      const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const content = headingMatch[2];
        out.push('<h' + level + '>' + processInline(escapeHtml(content)) + '</h' + level + '>');
        continue;
      }

      // Blockquote
      if (line.trim().startsWith('>')) {
        // collect consecutive blockquote lines
        let bqLines = [line.replace(/^>\s?/, '')];
        while (i + 1 < lines.length && lines[i + 1].trim().startsWith('>')) {
          i += 1;
          bqLines.push(lines[i].replace(/^>\s?/, ''));
        }
        const inner = bqLines.join('\n');
        out.push('<blockquote>' + markdownToHtml(inner) + '</blockquote>');
        continue;
      }

      // Ordered list
      const olMatch = line.match(/^\s*\d+\.\s+(.*)$/);
      if (olMatch) {
        if (!inOl) {
          // close ul if open
          if (inUl) { out.push('</ul>'); inUl = false; }
          inOl = true;
          out.push('<ol>');
        }
        out.push('<li>' + processInline(escapeHtml(olMatch[1])) + '</li>');
        continue;
      }

      // Unordered list
      const ulMatch = line.match(/^\s*[-+*]\s+(.*)$/);
      if (ulMatch) {
        if (!inUl) {
          if (inOl) { out.push('</ol>'); inOl = false; }
          inUl = true;
          out.push('<ul>');
        }
        out.push('<li>' + processInline(escapeHtml(ulMatch[1])) + '</li>');
        continue;
      }

      // Paragraph (fallback)
      out.push('<p>' + processInline(escapeHtml(line)) + '</p>');
    }

    // close any remaining open lists/code
    if (inCode) {
      const escaped = escapeHtml(codeBuffer.join('\n'));
      const langClass = codeLang ? ' class="language-' + escapeHtml(codeLang) + '"' : '';
      out.push('<pre><code' + langClass + '>' + escaped + '</code></pre>');
      inCode = false;
    }
    if (inUl) out.push('</ul>');
    if (inOl) out.push('</ol>');
    if (inBlockquote) out.push('</blockquote>');

    return out.join('\n');
  }

  async function loadMarkdown() {
    if (!markdownOutput) return;
    try {
      const res = await fetch('./report.md');
      if (!res.ok) throw new Error('Failed to fetch report.md: ' + res.statusText);
      const md = await res.text();
      const html = markdownToHtml(md);
      markdownOutput.innerHTML = html;
    } catch (err) {
      console.error(err);
      if (markdownError) {
        markdownError.innerHTML = '<div class="alert alert-danger" role="alert">Error loading markdown: ' + (err.message || err) + '</div>';
      }
      if (markdownOutput) markdownOutput.textContent = 'Unable to load report.';
    }
  }

  loadAndCompute();
  loadMarkdown();
});
