(function () {
  const CLIPS = [
    {
      name: 'Ocean Waves',
      url: 'https://cdn.pixabay.com/video/2024/06/12/216592_large.mp4',
    },
    {
      name: 'City Traffic',
      url: 'https://cdn.pixabay.com/video/2019/10/26/28635-369269498_large.mp4',
    },
    {
      name: 'Forest Path',
      url: 'https://cdn.pixabay.com/video/2021/02/11/64531-510878498_large.mp4',
    },
  ];

  const PRESETS = {
    cinematic: { brightness: 95, contrast: 130, saturate: 85, hue: 0, sepia: 10, blur: 0 },
    vintage: { brightness: 105, contrast: 90, saturate: 60, hue: 15, sepia: 40, blur: 0 },
    noir: { brightness: 100, contrast: 140, saturate: 0, hue: 0, sepia: 0, blur: 0 },
    vivid: { brightness: 105, contrast: 115, saturate: 180, hue: 0, sepia: 0, blur: 0 },
    cool: { brightness: 100, contrast: 105, saturate: 90, hue: 200, sepia: 0, blur: 0 },
    warm: { brightness: 105, contrast: 110, saturate: 110, hue: 340, sepia: 15, blur: 0 },
  };

  const defaults = { brightness: 100, contrast: 100, saturate: 100, hue: 0, sepia: 0, blur: 0 };

  let currentGrade = { ...defaults };
  let comparing = false;

  const video = document.getElementById('main-video');
  const overlay = document.getElementById('video-overlay');

  function buildClipThumbnails() {
    const container = document.getElementById('clip-thumbnails');
    container.innerHTML = '';
    CLIPS.forEach((clip, i) => {
      const thumb = document.createElement('div');
      thumb.className = 'clip-thumb';
      thumb.textContent = clip.name;
      thumb.addEventListener('click', () => loadClip(i));
      container.appendChild(thumb);
    });
  }

  function loadClip(index) {
    const clip = CLIPS[index];
    video.src = clip.url;
    video.load();
    video.play().catch(() => {});
    overlay.classList.add('hidden');

    document.querySelectorAll('.clip-thumb').forEach((el, i) => {
      el.classList.toggle('active', i === index);
    });
  }

  function applyGrade() {
    if (comparing) {
      video.style.filter = 'none';
    } else {
      const g = currentGrade;
      video.style.filter = [
        `brightness(${g.brightness}%)`,
        `contrast(${g.contrast}%)`,
        `saturate(${g.saturate}%)`,
        `hue-rotate(${g.hue}deg)`,
        `sepia(${g.sepia}%)`,
        `blur(${g.blur}px)`,
      ].join(' ');
    }
    updatePipeline();
  }

  function updatePipeline() {
    const container = document.getElementById('pipeline-nodes');
    container.innerHTML = '';
    const filters = [
      { name: 'Brightness', key: 'brightness', unit: '%', default: 100 },
      { name: 'Contrast', key: 'contrast', unit: '%', default: 100 },
      { name: 'Saturation', key: 'saturate', unit: '%', default: 100 },
      { name: 'Hue', key: 'hue', unit: '°', default: 0 },
      { name: 'Sepia', key: 'sepia', unit: '%', default: 0 },
      { name: 'Blur', key: 'blur', unit: 'px', default: 0 },
    ];

    filters.forEach((f, i) => {
      if (i > 0) {
        const arrow = document.createElement('span');
        arrow.className = 'pipeline-arrow';
        arrow.textContent = '→';
        container.appendChild(arrow);
      }
      const node = document.createElement('span');
      node.className = 'pipeline-node';
      const val = currentGrade[f.key];
      const isActive = val !== f.default;
      if (isActive) node.classList.add('active');
      node.textContent = `${f.name}: ${val}${f.unit}`;
      container.appendChild(node);
    });
  }

  function setupGradeControls() {
    const controls = document.querySelectorAll('#grade-controls input[type="range"]');
    controls.forEach(input => {
      const key = input.id.replace('grade-', '');
      const display = document.querySelector(`.grade-value[data-for="${input.id}"]`);

      input.addEventListener('input', () => {
        const val = parseFloat(input.value);
        currentGrade[key] = val;
        if (key === 'hue') display.textContent = val + '°';
        else if (key === 'blur') display.textContent = val + 'px';
        else display.textContent = val + '%';
        applyGrade();
        document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active'));
      });
    });
  }

  function setGradeFromPreset(preset) {
    const values = PRESETS[preset];
    if (!values) return;
    currentGrade = { ...values };

    Object.keys(values).forEach(key => {
      const input = document.getElementById('grade-' + key);
      if (input) {
        input.value = values[key];
        const display = document.querySelector(`.grade-value[data-for="grade-${key}"]`);
        if (key === 'hue') display.textContent = values[key] + '°';
        else if (key === 'blur') display.textContent = values[key] + 'px';
        else display.textContent = values[key] + '%';
      }
    });

    applyGrade();
  }

  function resetGrade() {
    currentGrade = { ...defaults };
    Object.keys(defaults).forEach(key => {
      const input = document.getElementById('grade-' + key);
      if (input) {
        input.value = defaults[key];
        const display = document.querySelector(`.grade-value[data-for="grade-${key}"]`);
        if (key === 'hue') display.textContent = defaults[key] + '°';
        else if (key === 'blur') display.textContent = defaults[key] + 'px';
        else display.textContent = defaults[key] + '%';
      }
    });
    applyGrade();
    document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active'));
  }

  function init() {
    buildClipThumbnails();
    setupGradeControls();
    updatePipeline();

    document.getElementById('vid-play-btn').addEventListener('click', () => {
      video.play().catch(() => {});
    });

    document.getElementById('vid-pause-btn').addEventListener('click', () => {
      video.pause();
    });

    document.getElementById('compare-btn').addEventListener('click', function () {
      comparing = !comparing;
      this.textContent = comparing ? 'Compare: Graded' : 'Compare: Original';
      applyGrade();
    });

    document.getElementById('reset-grade-btn').addEventListener('click', resetGrade);

    document.querySelectorAll('.btn-preset').forEach(btn => {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.btn-preset').forEach(b => b.classList.remove('active'));
        this.classList.add('active');
        setGradeFromPreset(this.dataset.preset);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
