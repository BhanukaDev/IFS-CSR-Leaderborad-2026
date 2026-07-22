window.Fmt = (function () {
  function formatTime(ms) {
    if (ms == null || Number.isNaN(ms)) return '—';
    const totalMs = Math.max(0, Math.round(ms));
    const m = Math.floor(totalMs / 60000);
    const s = Math.floor((totalMs % 60000) / 1000);
    const millis = totalMs % 1000;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
  }

  /** Parse "mm:ss.mmm", "ss.mmm" or plain seconds into milliseconds. */
  function parseTime(text) {
    if (text == null) return null;
    const str = String(text).trim();
    if (!str) return null;
    const parts = str.split(':');
    let minutes = 0;
    let secondsPart = str;
    if (parts.length === 2) {
      minutes = parseFloat(parts[0]) || 0;
      secondsPart = parts[1];
    }
    const seconds = parseFloat(secondsPart) || 0;
    return Math.round(minutes * 60000 + seconds * 1000);
  }

  function ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }

  return { formatTime, parseTime, ordinal, escapeHtml };
})();
