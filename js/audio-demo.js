(function () {
  const TRACKS = [
    { name: 'Kick', freq: 60, type: 'kick' },
    { name: 'Snare', freq: 200, type: 'snare' },
    { name: 'Hi-Hat', freq: 6000, type: 'hihat' },
    { name: 'Clap', freq: 1200, type: 'clap' },
  ];

  const STEPS = 16;
  let bpm = 120;
  let swing = 0;
  let playing = false;
  let currentStep = 0;
  let intervalId = null;
  let audioCtx = null;
  let masterGain = null;
  let analyser = null;
  let delayNode = null;
  let delayGain = null;
  let reverbNode = null;
  let reverbGain = null;
  let reverbEnabled = false;
  let delayEnabled = false;

  const grid = [];
  const trackGains = [];
  const trackMuted = [];
  const trackSolo = [];

  TRACKS.forEach(() => {
    grid.push(new Array(STEPS).fill(false));
    trackGains.push(80);
    trackMuted.push(false);
    trackSolo.push(false);
  });

  function initAudioContext() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.8;

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;

    delayNode = audioCtx.createDelay(1.0);
    delayNode.delayTime.value = 0.3;
    delayGain = audioCtx.createGain();
    delayGain.gain.value = 0;
    const delayFeedback = audioCtx.createGain();
    delayFeedback.gain.value = 0.3;
    delayNode.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayNode.connect(delayGain);
    delayGain.connect(masterGain);

    reverbGain = audioCtx.createGain();
    reverbGain.gain.value = 0;
    reverbNode = audioCtx.createConvolver();
    buildReverbIR();
    reverbNode.connect(reverbGain);
    reverbGain.connect(masterGain);

    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);

    startVisualizer();
  }

  function buildReverbIR() {
    const rate = audioCtx.sampleRate;
    const length = rate * 1.5;
    const buffer = audioCtx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.5);
      }
    }
    reverbNode.buffer = buffer;
  }

  function playSound(trackIndex) {
    const track = TRACKS[trackIndex];
    const now = audioCtx.currentTime;

    if (track.type === 'kick') {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.15);
      gain.gain.setValueAtTime(1.0, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(gain);
      connectToMaster(gain, trackIndex);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (track.type === 'snare') {
      const noise = createNoiseBuffer(0.15);
      const noiseGain = audioCtx.createGain();
      noiseGain.gain.setValueAtTime(0.8, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      const noiseFilter = audioCtx.createBiquadFilter();
      noiseFilter.type = 'highpass';
      noiseFilter.frequency.value = 1000;
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);

      const osc = audioCtx.createOscillator();
      const oscGain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 180;
      oscGain.gain.setValueAtTime(0.7, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(oscGain);

      const merge = audioCtx.createGain();
      noiseGain.connect(merge);
      oscGain.connect(merge);
      connectToMaster(merge, trackIndex);
      noise.start(now);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (track.type === 'hihat') {
      const noise = createNoiseBuffer(0.08);
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 7000;
      noise.connect(filter);
      filter.connect(gain);
      connectToMaster(gain, trackIndex);
      noise.start(now);
    } else if (track.type === 'clap') {
      for (let i = 0; i < 3; i++) {
        const noise = createNoiseBuffer(0.04);
        const gain = audioCtx.createGain();
        const offset = i * 0.01;
        gain.gain.setValueAtTime(0, now + offset);
        gain.gain.linearRampToValueAtTime(0.6, now + offset + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.04);
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 2000;
        filter.Q.value = 2;
        noise.connect(filter);
        filter.connect(gain);
        connectToMaster(gain, trackIndex);
        noise.start(now + offset);
      }
    }
  }

  function connectToMaster(node, trackIndex) {
    const channelGain = audioCtx.createGain();
    const vol = trackGains[trackIndex] / 100;
    const anySolo = trackSolo.some(s => s);
    let effective = vol;
    if (trackMuted[trackIndex]) effective = 0;
    else if (anySolo && !trackSolo[trackIndex]) effective = 0;
    channelGain.gain.value = effective;
    node.connect(channelGain);
    channelGain.connect(masterGain);
    if (reverbEnabled) {
      const sendGain = audioCtx.createGain();
      sendGain.gain.value = 0.4;
      node.connect(sendGain);
      sendGain.connect(reverbNode);
    }
    if (delayEnabled) {
      const sendGain = audioCtx.createGain();
      sendGain.gain.value = 0.3;
      node.connect(sendGain);
      sendGain.connect(delayNode);
    }
  }

  function createNoiseBuffer(duration) {
    const sampleRate = audioCtx.sampleRate;
    const length = sampleRate * duration;
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    return source;
  }

  function tick() {
    const stepEls = document.querySelectorAll('.seq-step');
    stepEls.forEach(el => el.classList.remove('playing'));

    TRACKS.forEach((_, ti) => {
      const el = stepEls[ti * STEPS + currentStep];
      if (el) el.classList.add('playing');
      if (grid[ti][currentStep]) {
        playSound(ti);
      }
    });

    currentStep = (currentStep + 1) % STEPS;
  }

  function getStepInterval() {
    const baseInterval = (60 / bpm) * 1000 / 4;
    return baseInterval;
  }

  function startPlayback() {
    if (playing) return;
    initAudioContext();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    playing = true;
    currentStep = 0;
    scheduleNext();
    document.getElementById('play-btn').textContent = '⏸ Pause';
  }

  function scheduleNext() {
    if (!playing) return;
    tick();
    const baseMs = getStepInterval();
    const isOffbeat = currentStep % 2 === 0;
    const swingMs = isOffbeat ? baseMs * (1 + swing / 200) : baseMs * (1 - swing / 200);
    intervalId = setTimeout(scheduleNext, swingMs);
  }

  function stopPlayback() {
    playing = false;
    clearTimeout(intervalId);
    currentStep = 0;
    document.querySelectorAll('.seq-step').forEach(el => el.classList.remove('playing'));
    document.getElementById('play-btn').textContent = '▶ Play';
  }

  function buildSequencerGrid() {
    const container = document.getElementById('sequencer-grid');
    container.innerHTML = '';
    TRACKS.forEach((track, ti) => {
      const row = document.createElement('div');
      row.className = 'seq-row';
      const label = document.createElement('div');
      label.className = 'seq-label';
      label.textContent = track.name;
      row.appendChild(label);

      for (let si = 0; si < STEPS; si++) {
        const step = document.createElement('div');
        step.className = 'seq-step';
        if (si % 4 === 0) step.classList.add('beat-marker');
        if (grid[ti][si]) step.classList.add('active');
        step.addEventListener('click', () => {
          initAudioContext();
          grid[ti][si] = !grid[ti][si];
          step.classList.toggle('active');
          if (grid[ti][si]) playSound(ti);
        });
        row.appendChild(step);
      }
      container.appendChild(row);
    });
  }

  function buildMixer() {
    const container = document.getElementById('mixer-channels');
    container.innerHTML = '';
    TRACKS.forEach((track, ti) => {
      const ch = document.createElement('div');
      ch.className = 'mixer-channel';
      ch.innerHTML = `
        <h4>${track.name}</h4>
        <div class="channel-vol">
          <label>Vol</label>
          <input type="range" min="0" max="100" value="${trackGains[ti]}" data-track="${ti}">
          <span>${trackGains[ti]}</span>
        </div>
        <div class="channel-buttons">
          <button class="btn btn-mute" data-track="${ti}">M</button>
          <button class="btn btn-solo" data-track="${ti}">S</button>
        </div>
      `;
      const slider = ch.querySelector('input[type="range"]');
      const display = ch.querySelector('.channel-vol span');
      slider.addEventListener('input', () => {
        trackGains[ti] = parseInt(slider.value);
        display.textContent = slider.value;
      });
      const muteBtn = ch.querySelector('.btn-mute');
      muteBtn.addEventListener('click', () => {
        trackMuted[ti] = !trackMuted[ti];
        muteBtn.classList.toggle('active');
      });
      const soloBtn = ch.querySelector('.btn-solo');
      soloBtn.addEventListener('click', () => {
        trackSolo[ti] = !trackSolo[ti];
        soloBtn.classList.toggle('active');
      });
      container.appendChild(ch);
    });
  }

  function startVisualizer() {
    const waveCanvas = document.getElementById('waveform-canvas');
    const specCanvas = document.getElementById('spectrum-canvas');
    const waveCtx = waveCanvas.getContext('2d');
    const specCtx = specCanvas.getContext('2d');

    function resize(canvas) {
      canvas.width = canvas.clientWidth * (window.devicePixelRatio || 1);
      canvas.height = canvas.clientHeight * (window.devicePixelRatio || 1);
    }
    resize(waveCanvas);
    resize(specCanvas);

    const bufferLength = analyser.frequencyBinCount;
    const timeData = new Uint8Array(bufferLength);
    const freqData = new Uint8Array(bufferLength);

    function draw() {
      requestAnimationFrame(draw);
      analyser.getByteTimeDomainData(timeData);
      analyser.getByteFrequencyData(freqData);

      const wW = waveCanvas.width;
      const wH = waveCanvas.height;
      waveCtx.fillStyle = '#0d0d0d';
      waveCtx.fillRect(0, 0, wW, wH);
      waveCtx.lineWidth = 2;
      waveCtx.strokeStyle = '#00b4d8';
      waveCtx.beginPath();
      const sliceWidth = wW / bufferLength;
      let x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = timeData[i] / 128.0;
        const y = (v * wH) / 2;
        if (i === 0) waveCtx.moveTo(x, y);
        else waveCtx.lineTo(x, y);
        x += sliceWidth;
      }
      waveCtx.lineTo(wW, wH / 2);
      waveCtx.stroke();

      const sW = specCanvas.width;
      const sH = specCanvas.height;
      specCtx.fillStyle = '#0d0d0d';
      specCtx.fillRect(0, 0, sW, sH);
      const barCount = 64;
      const barWidth = sW / barCount;
      const step = Math.floor(bufferLength / barCount);
      for (let i = 0; i < barCount; i++) {
        const val = freqData[i * step];
        const barHeight = (val / 255) * sH;
        const hue = (i / barCount) * 60 + 180;
        specCtx.fillStyle = `hsl(${hue}, 80%, 55%)`;
        specCtx.fillRect(i * barWidth, sH - barHeight, barWidth - 1, barHeight);
      }
    }
    draw();
  }

  function init() {
    buildSequencerGrid();
    buildMixer();

    document.getElementById('play-btn').addEventListener('click', () => {
      if (playing) stopPlayback();
      else startPlayback();
    });
    document.getElementById('stop-btn').addEventListener('click', stopPlayback);

    const bpmSlider = document.getElementById('bpm-slider');
    const bpmDisplay = document.getElementById('bpm-value');
    bpmSlider.addEventListener('input', () => {
      bpm = parseInt(bpmSlider.value);
      bpmDisplay.textContent = bpm;
    });

    const swingSlider = document.getElementById('swing-slider');
    const swingDisplay = document.getElementById('swing-value');
    swingSlider.addEventListener('input', () => {
      swing = parseInt(swingSlider.value);
      swingDisplay.textContent = swing + '%';
    });

    const masterVol = document.getElementById('master-volume');
    const masterDisplay = document.getElementById('master-vol-display');
    masterVol.addEventListener('input', () => {
      masterDisplay.textContent = masterVol.value;
      if (masterGain) masterGain.gain.value = masterVol.value / 100;
    });

    document.getElementById('reverb-btn').addEventListener('click', function () {
      initAudioContext();
      reverbEnabled = !reverbEnabled;
      reverbGain.gain.value = reverbEnabled ? 0.5 : 0;
      this.textContent = 'Reverb: ' + (reverbEnabled ? 'ON' : 'OFF');
      this.classList.toggle('active');
    });

    document.getElementById('delay-btn').addEventListener('click', function () {
      initAudioContext();
      delayEnabled = !delayEnabled;
      delayGain.gain.value = delayEnabled ? 0.4 : 0;
      this.textContent = 'Delay: ' + (delayEnabled ? 'ON' : 'OFF');
      this.classList.toggle('active');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
