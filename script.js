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

  // ------------------------
  // GitHub user lookup feature
  // ------------------------
  const ghForm = document.getElementById('github-user-16304798');
  const ghInput = document.getElementById('github-username-16304798');
  const ghFeedback = document.getElementById('github-feedback-16304798');
  const ghCreatedAt = document.getElementById('github-created-at');
  const ghSubmitBtn = document.getElementById('github-submit-16304798');

  // Helper: validate username according to GitHub rules (basic)
  function validateGithubUsername(name) {
    if (!name) return { ok: false, msg: 'Username is required.' };
    const trimmed = name.trim();
    if (trimmed.length === 0) return { ok: false, msg: 'Username is required.' };
    if (trimmed.length > 39) return { ok: false, msg: 'Username must be 39 characters or less.' };
    // Allowed: alphanumeric or hyphens; cannot begin or end with hyphen; no consecutive hyphens enforcement omitted for simplicity
    if (!/^[a-zA-Z0-9-]+$/.test(trimmed)) return { ok: false, msg: 'Username may only contain letters, numbers, and hyphens.' };
    if (/^-|-$/.test(trimmed)) return { ok: false, msg: 'Username cannot begin or end with a hyphen.' };
    return { ok: true, value: trimmed };
  }

  function setFeedback(message, type = 'info') {
    if (!ghFeedback) return;
    if (!message) {
      ghFeedback.innerHTML = '';
      return;
    }
    const cls = type === 'error' ? 'alert-danger' : (type === 'success' ? 'alert-success' : 'alert-info');
    ghFeedback.innerHTML = '<div class="alert ' + cls + ' p-2 mb-1" role="alert">' + escapeHtml(String(message)) + '</div>';
  }

  function formatDateYYYYMMDD(isoString) {
    try {
      const d = new Date(isoString);
      if (Number.isNaN(d.getTime())) return null;
      // Use toISOString and slice
      return d.toISOString().slice(0, 10);
    } catch (e) {
      return null;
    }
  }

  if (ghForm && ghInput && ghCreatedAt && ghSubmitBtn) {
    ghForm.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      setFeedback('');
      ghCreatedAt.textContent = '—';

      const raw = ghInput.value || '';
      const v = validateGithubUsername(raw);
      if (!v.ok) {
        setFeedback(v.msg, 'error');
        return;
      }

      const username = v.value;
      // UI state
      ghSubmitBtn.disabled = true;
      setFeedback('Looking up user "' + username + '"...');

      const url = 'https://api.github.com/users/' + encodeURIComponent(username);
      try {
        const res = await fetch(url, { headers: { 'Accept': 'application/vnd.github.v3+json' } });
        if (res.status === 404) {
          setFeedback('User not found.', 'error');
          ghCreatedAt.textContent = 'Not found';
          return;
        }
        if (!res.ok) {
          // try parse body for a message
          let bodyText = '';
          try { const j = await res.json(); bodyText = j && j.message ? (': ' + j.message) : ''; } catch (e) { bodyText = ''; }
          setFeedback('GitHub API error: ' + res.status + (bodyText || ''), 'error');
          ghCreatedAt.textContent = 'N/A';
          return;
        }

        const data = await res.json();
        if (!data || !data.created_at) {
          setFeedback('Unexpected response from GitHub API.', 'error');
          ghCreatedAt.textContent = 'N/A';
          return;
        }

        const formatted = formatDateYYYYMMDD(data.created_at);
        if (!formatted) {
          setFeedback('Could not parse creation date.', 'error');
          ghCreatedAt.textContent = 'N/A';
          return;
        }

        ghCreatedAt.textContent = formatted;
        setFeedback('Found user "' + username + '".', 'success');
      } catch (err) {
        console.error('Fetch error for GitHub API', err);
        setFeedback('Network error while contacting GitHub API.', 'error');
        ghCreatedAt.textContent = 'N/A';
      } finally {
        ghSubmitBtn.disabled = false;
      }
    });
  } else {
    // If elements not present, just log (shouldn't happen)
    if (!ghForm) console.warn('GitHub form element #github-user-16304798 not found');
  }

  // ------------------------
  // Product gallery feature
  // ------------------------
  // Products map to attachment filenames (these files exist in repo root)
  const products = [
    { file: './laptop.png', name: 'Laptop' },
    { file: './mouse.png', name: 'Mouse' },
    { file: './keyboard.png', name: 'Keyboard' }
  ];

  const galleryEl = document.getElementById('product-gallery');
  const modalEl = document.getElementById('image-modal');
  const modalImg = document.getElementById('image-modal-img');
  const modalCaption = document.getElementById('image-modal-caption');
  const modalCloseBtn = document.getElementById('image-modal-close');

  function buildGallery() {
    if (!galleryEl) return;
    galleryEl.innerHTML = ''; // clear

    products.forEach((p, idx) => {
      const item = document.createElement('div');
      item.className = 'product-item';
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');
      item.setAttribute('data-src', p.file);
      item.setAttribute('data-name', p.name);

      const img = document.createElement('img');
      img.src = p.file;
      img.alt = p.name;
      img.loading = 'lazy';

      // overlay
      const overlay = document.createElement('div');
      overlay.className = 'product-overlay';
      overlay.innerHTML = '<small>' + escapeHtml(p.name) + '</small>';

      // click handler
      function openHandler(ev) {
        ev.preventDefault();
        showImageModal(p.file, p.name);
      }

      item.addEventListener('click', openHandler);
      item.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          showImageModal(p.file, p.name);
        }
      });

      // handle image load error gracefully
      img.addEventListener('error', () => {
        img.alt = p.name + ' (image failed to load)';
        img.style.objectFit = 'contain';
      });

      item.appendChild(img);
      item.appendChild(overlay);
      galleryEl.appendChild(item);
    });
  }

  function showImageModal(src, caption) {
    if (!modalEl || !modalImg || !modalCaption) return;
    modalImg.src = src;
    modalImg.alt = caption || 'Image';
    modalCaption.textContent = caption || '';
    modalEl.classList.add('show');
    modalEl.setAttribute('aria-hidden', 'false');

    // trap focus to close button for simplicity
    setTimeout(() => modalCloseBtn && modalCloseBtn.focus(), 50);

    // attach key listener
    document.addEventListener('keydown', handleModalKeydown);
  }

  function closeImageModal() {
    if (!modalEl) return;
    modalEl.classList.remove('show');
    modalEl.setAttribute('aria-hidden', 'true');
    // clear src to free memory
    if (modalImg) modalImg.src = '';
    document.removeEventListener('keydown', handleModalKeydown);
  }

  function handleModalKeydown(ev) {
    if (ev.key === 'Escape') {
      closeImageModal();
    }
  }

  // click on backdrop should close
  if (modalEl) {
    modalEl.addEventListener('click', (ev) => {
      const target = ev.target;
      if (target && target.getAttribute && target.getAttribute('data-close') === 'true') {
        closeImageModal();
      }
    });
  }

  if (modalCloseBtn) {
    modalCloseBtn.addEventListener('click', (ev) => { ev.preventDefault(); closeImageModal(); });
  }

  // initialize gallery
  buildGallery();

});
