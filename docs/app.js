(function () {
  var root = document.documentElement;
  root.classList.add('js');

  var STORAGE_KEY = 'opentypora-site-theme';
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function readSaved() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return null;
    }
  }

  function save(theme) {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (e) {
      /* ignore */
    }
  }

  function apply(theme) {
    root.setAttribute('data-theme', theme);
  }

  var saved = readSaved();
  apply(saved === 'light' || saved === 'dark' ? saved : media && media.matches ? 'dark' : 'light');

  var toggle = document.getElementById('theme-toggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      apply(next);
      save(next);
    });
  }

  if (media && media.addEventListener) {
    media.addEventListener('change', function (event) {
      if (!readSaved()) apply(event.matches ? 'dark' : 'light');
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
      } catch (e) {
        /* ignore */
      }
      document.body.removeChild(area);
      resolve();
    });
  }

  var copyBtn = document.getElementById('copy-btn');
  var cmd = document.getElementById('cmd-code');
  if (copyBtn && cmd) {
    copyBtn.addEventListener('click', function () {
      var original = copyBtn.textContent;
      copyText(cmd.textContent || '').then(function () {
        copyBtn.textContent = '已复制';
        setTimeout(function () {
          copyBtn.textContent = original;
        }, 1600);
      });
    });
  }

  var items = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  var reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!('IntersectionObserver' in window) || reduceMotion) {
    items.forEach(function (el) {
      el.classList.add('visible');
    });
  } else {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -36px 0px' },
    );
    items.forEach(function (el) {
      io.observe(el);
    });
  }
})();
