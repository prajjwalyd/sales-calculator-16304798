document.addEventListener('DOMContentLoaded', () => {
  const totalEl = document.getElementById('total-sales');
  const spinner = document.getElementById('loading-spinner');
  const errorContainer = document.getElementById('error-container');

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

  loadAndCompute();
});
