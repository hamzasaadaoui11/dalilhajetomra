(() => {
  const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const toAr = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d]);
  const escAttr = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const loadJSON = (k, fallback) => {
    try { return JSON.parse(localStorage.getItem(k)) ?? fallback; }
    catch { return fallback; }
  };
  const saveJSON = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
  };

  const savedSession = loadJSON('rh_session', null);
  const state = {
    tab: savedSession?.tab || 'home',
    readerGuide: savedSession?.readerGuide || null, // 'umrah' | 'hajj' | null
    readerIndex: typeof savedSession?.readerIndex === 'number' ? savedSession.readerIndex : 0,
    toolsSub: savedSession?.toolsSub || 'checklist', // 'checklist' | 'prohibitions' | 'info' | 'timeline' | 'sources'
    counterMode: savedSession?.counterMode || 'tawaf', // 'tawaf' | 'sai'
    counts: loadJSON('rh_counts', { tawaf: 0, sai: 0 }),
    completed: loadJSON('rh_done', { umrah: [], hajj: [] }),
    checklist: loadJSON('rh_checklist', {}),
    pilgrimInfo: loadJSON('rh_info', { name: '', makkahHotel: '', madinahMina: '', guidePhone: '' }),
    lastRead: loadJSON('rh_last', null),
    fontScale: loadJSON('rh_scale', 1),
    theme: localStorage.getItem('rh_theme') || 'light',
    offlineReady: false,
    deferredPrompt: null
  };

  function persistSession() {
    saveJSON('rh_session', {
      tab: state.tab,
      readerGuide: state.readerGuide,
      readerIndex: state.readerIndex,
      toolsSub: state.toolsSub,
      counterMode: state.counterMode
    });
  }

  const mainEl = document.getElementById('appMain');
  const topTitle = document.getElementById('topTitle');
  const topSub = document.getElementById('topSub');
  const backBtn = document.getElementById('backBtn');
  const brandMark = document.querySelector('.brand-mark');
  const installModal = document.getElementById('installModal');
  const installModalBody = document.getElementById('installModalBody');

  function applyPrefs() {
    document.documentElement.style.setProperty('--scale', state.fontScale);
    document.documentElement.setAttribute('data-theme', state.theme);
    document.getElementById('themeBtn').innerHTML = state.theme === 'dark' ? window.ICONS.sun : window.ICONS.moon;
  }

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function setActiveNav(tab) {
    document.querySelectorAll('.nav-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
  }

  function openStage(guide, index) {
    const list = guide === 'umrah' ? window.UMRAH_STAGES : window.HAJJ_STAGES;
    state.tab = guide;
    state.readerGuide = guide;
    state.readerIndex = Math.max(0, Math.min(index, list.length - 1));
    state.lastRead = { guide, index: state.readerIndex, title: list[state.readerIndex].shortTitle };
    saveJSON('rh_last', state.lastRead);
    persistSession();
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
    mainEl.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openTab(tab, toolsSub) {
    state.tab = tab;
    state.readerGuide = null;
    if (toolsSub) state.toolsSub = toolsSub;
    persistSession();
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
    mainEl.scrollTo({ top: 0, behavior: 'instant' });
  }

  function toggleStageDone(guide, id) {
    const arr = state.completed[guide] || [];
    const idx = arr.indexOf(id);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(id);
    state.completed[guide] = arr;
    saveJSON('rh_done', state.completed);
    render();
  }

  function showInstallGuide() {
    if (state.deferredPrompt) {
      state.deferredPrompt.prompt();
      state.deferredPrompt.userChoice.then(() => { state.deferredPrompt = null; });
      return;
    }
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    installModalBody.innerHTML = isIOS
      ? `
        <div class="modal-step"><strong>١.</strong> اضغط على زر <strong>المشاركة ${window.ICONS.shareIOS}</strong> في أسفل متصفح Safari.</div>
        <div class="modal-step"><strong>٢.</strong> اختر <strong>«إضافة إلى الشاشة الرئيسية»</strong> ثم اضغط <strong>«إضافة»</strong>.</div>
        <div class="modal-step" style="display:flex;align-items:flex-start;gap:8px;"><span style="color:var(--green);margin-top:2px;">${window.ICONS.checkCircle}</span><span>سيظهر تطبيق <strong>${escAttr(window.APP_CONFIG.brandName)}</strong> على شاشة الآيفون وسيعمل <strong>100% بدون إنترنت</strong>.</span></div>
      `
      : `
        <div class="modal-step"><strong>١.</strong> اضغط على قائمة المتصفح <strong>(⋮)</strong> في الأعلى.</div>
        <div class="modal-step"><strong>٢.</strong> اختر <strong>«تثبيت التطبيق»</strong> أو <strong>«إضافة إلى الشاشة الرئيسية»</strong>.</div>
        <div class="modal-step" style="display:flex;align-items:flex-start;gap:8px;"><span style="color:var(--green);margin-top:2px;">${window.ICONS.checkCircle}</span><span>سيعمل التطبيق بعدها مثل أي تطبيق عادي و<strong>بدون إنترنت</strong> في الحرم وعرفة ومنى.</span></div>
      `;
    installModal.classList.remove('hidden');
  }

  // ============ RENDER VIEWS ============
  function renderHome() {
    topTitle.textContent = window.APP_CONFIG.brandName;
    topSub.textContent = state.offlineReady
      ? 'دليل العمرة والحج · جاهز بلا إنترنت ✓'
      : 'دليل العمرة والحج · يعمل بلا إنترنت';
    backBtn.classList.add('hidden');

    const umrahDone = state.completed.umrah.length;
    const hajjDone = state.completed.hajj.length;

    let html = `
      <div class="hero-card">
        <div class="hero-bismillah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
        <h2>أهلاً بضيف الرحمن</h2>
        <p>كل مناسك العمرة والحج مرتّبة خطوة بخطوة، بالأدعية المشكولة والتنبيهات وعدّاد الطواف والسعي.</p>
        <div class="hero-badges">
          <span class="hero-badge">${window.ICONS.wifiOff}<span>بلا إنترنت</span></span>
          <span class="hero-badge">${window.ICONS.typeSize}<span>خط قابل للتكبير</span></span>
          <span class="hero-badge">${window.ICONS.shieldCheck}<span>مصادر موثوقة</span></span>
        </div>
      </div>
    `;

    if (!isStandalone()) {
      html += `
        <div class="install-banner">
          <div class="install-banner-lead">
            <img src="./icons/icon-192.png" alt="أيقونة تطبيق رفيق الحرم" class="install-app-thumb" />
            <div class="install-banner-text">
              <strong>ثبّت التطبيق على هاتفك</strong>
              للوصول السريع والعمل 100% بدون إنترنت
            </div>
          </div>
          <button id="installBtn" class="btn-primary">${window.ICONS.download}<span>تثبيت</span></button>
        </div>
      `;
    }

    if (state.lastRead) {
      const gName = state.lastRead.guide === 'umrah' ? 'العمرة' : 'الحج';
      html += `
        <div class="resume-card" id="resumeBtn">
          <div>
            <div class="lbl">متابعة القراءة من حيث توقفت</div>
            <div class="val">${gName}: ${state.lastRead.title}</div>
          </div>
          <span style="color:var(--green); display:inline-flex;">${window.ICONS.chevLeft}</span>
        </div>
      `;
    }

    html += `
      <div class="dual-guides">
        <button class="guide-tile" id="goUmrah">
          <span class="guide-emblem">${window.ICONS.kaabaHero}</span>
          <h3>دليل العمرة</h3>
          <div class="meta">١١ مرحلة · أتممت ${toAr(umrahDone)}</div>
        </button>
        <button class="guide-tile" id="goHajj">
          <span class="guide-emblem">${window.ICONS.hajjHero}</span>
          <h3>دليل الحج</h3>
          <div class="meta">١٢ مرحلة · أتممت ${toAr(hajjDone)}</div>
        </button>
      </div>

      <div class="quick-grid">
        <button class="quick-tile" data-jump="counter">
          <div class="quick-ico tone-green">${window.ICONS.counter}</div>
          <div><strong>عدّاد الأشواط</strong><span>الطواف والسعي (٧)</span></div>
        </button>
        <button class="quick-tile" data-jump="tools:checklist">
          <div class="quick-ico tone-gold">${window.ICONS.checklist}</div>
          <div><strong>قائمة السفر</strong><span>الوثائق والحقيبة</span></div>
        </button>
        <button class="quick-tile" data-jump="tools:prohibitions">
          <div class="quick-ico tone-terracotta">${window.ICONS.prohibitions}</div>
          <div><strong>محظورات الإحرام</strong><span>للرجال والنساء</span></div>
        </button>
        <button class="quick-tile" data-jump="tools:info">
          <div class="quick-ico tone-cocoa">${window.ICONS.phoneCard}</div>
          <div><strong>بياناتي والطوارئ</strong><span>الفندق والمرشد و911</span></div>
        </button>
      </div>
    `;

    mainEl.innerHTML = html;

    const inst = document.getElementById('installBtn');
    if (inst) inst.addEventListener('click', showInstallGuide);
    const res = document.getElementById('resumeBtn');
    if (res) res.addEventListener('click', () => openStage(state.lastRead.guide, state.lastRead.index));
    document.getElementById('goUmrah').addEventListener('click', () => openTab('umrah'));
    document.getElementById('goHajj').addEventListener('click', () => openTab('hajj'));
    mainEl.querySelectorAll('.quick-tile').forEach((el) => {
      el.addEventListener('click', () => {
        const [t, sub] = el.dataset.jump.split(':');
        openTab(t, sub);
      });
    });
  }

  function renderStageList(guide) {
    const isUmrah = guide === 'umrah';
    const list = isUmrah ? window.UMRAH_STAGES : window.HAJJ_STAGES;
    const doneSet = new Set(state.completed[guide]);

    topTitle.textContent = isUmrah ? 'دليل العمرة' : 'دليل الحج (التمتّع)';
    topSub.textContent = isUmrah ? '١١ مرحلة مرتّبة من الإحرام حتى التحلّل' : '١٢ مرحلة مرتّبة من ٨ ذي الحجة حتى الوداع';
    backBtn.classList.add('hidden');

    let html = `
      <div class="section-header-card">
        <div>
          <h2>${isUmrah ? 'مراحل العمرة (١١)' : 'مراحل الحج (١٢)'}</h2>
          <p>أتممت ${toAr(doneSet.size)} من ${toAr(list.length)} — اضغط على أي مرحلة</p>
        </div>
        ${!isUmrah ? '<button id="goTimelineBtn" class="btn-outline" style="padding:8px 10px; font-size:12px;">خريطة الأيام</button>' : ''}
      </div>
      <div class="stage-list">
    `;

    list.forEach((st, idx) => {
      const done = doneSet.has(st.id);
      html += `
        <button class="stage-row ${done ? 'completed' : ''}" data-idx="${idx}">
          <span class="stage-num">${done ? window.ICONS.check : toAr(st.id)}</span>
          <div class="stage-row-info">
            <div class="stage-row-title">${st.title}</div>
            ${st.day ? `<div class="stage-row-day">${st.day}</div>` : ''}
          </div>
          <span class="stage-chevron">${window.ICONS.chevLeft}</span>
        </button>
      `;
    });
    html += '</div>';

    mainEl.innerHTML = html;
    mainEl.querySelectorAll('.stage-row').forEach((btn) => {
      btn.addEventListener('click', () => openStage(guide, +btn.dataset.idx));
    });
    const tlBtn = document.getElementById('goTimelineBtn');
    if (tlBtn) tlBtn.addEventListener('click', () => openTab('tools', 'timeline'));
  }

  function renderReader() {
    const guide = state.readerGuide;
    const list = guide === 'umrah' ? window.UMRAH_STAGES : window.HAJJ_STAGES;
    const st = list[state.readerIndex];
    const done = state.completed[guide].includes(st.id);

    topTitle.textContent = `${guide === 'umrah' ? 'العمرة' : 'الحج'} · ${toAr(st.id)} مِنْ ${toAr(list.length)}`;
    topSub.textContent = 'اسحب يميناً أو يساراً للتنقل';
    backBtn.classList.remove('hidden');

    const rail = list.map((s, i) => {
      if (i === state.readerIndex) return '<span class="active"></span>';
      if (i < state.readerIndex || state.completed[guide].includes(s.id)) return '<span class="done"></span>';
      return '<span></span>';
    }).join('');

    const duasHtml = st.duas.map((d) => `
      <div class="dua-card">
        <div class="dua-top">
          <span class="dua-when">${d.when}</span>
          <span class="dua-tag">${d.tag}</span>
        </div>
        <div class="dua-body ${d.size || ''}">${d.text}</div>
      </div>
    `).join('');

    const counterShortcut = st.counterMode ? `
      <button id="openCounterNow" class="btn-primary" style="width:100%; margin-bottom:12px; background:var(--green);">
        ${window.ICONS.counter}<span>افتح عدّاد ${st.counterMode === 'tawaf' ? 'الطواف (٧ أشواط)' : 'السعي (٧ أشواط)'}</span>
      </button>` : '';

    mainEl.innerHTML = `
      <div class="progress-rail">${rail}</div>
      <div class="reader-head">
        ${st.day ? `<div class="day-pill">${st.day}</div>` : ''}
        <h2>${st.title}</h2>
        ${st.subtitle ? `<div class="sub">${st.subtitle}</div>` : ''}
      </div>

      ${st.diagram ? window.DIAGRAMS[st.diagram] : ''}
      ${counterShortcut}

      <div class="steps-box">
        <ul>${st.steps.map((s) => `<li>${s}</li>`).join('')}</ul>
      </div>

      ${duasHtml}

      <div class="tanbih-card">
        <div class="tanbih-divider"><span class="line"></span><span class="lbl">◆ تَنْبِيهٌ مُهِمٌّ ◆</span><span class="line"></span></div>
        <p>${st.tanbih}</p>
      </div>

      <div class="stage-actions">
        <button id="markDoneBtn" class="done-toggle ${done ? 'active' : ''}" style="display:flex;align-items:center;justify-content:center;gap:8px;">
          ${window.ICONS.checkCircle}<span>${done ? 'تم إتمام هذه المرحلة' : 'ضع علامة عند إتمام المرحلة'}</span>
        </button>
        <div class="reader-nav">
          <button id="prevStageBtn" class="btn-outline" ${state.readerIndex === 0 ? 'disabled style="opacity:0.4"' : ''}>${window.ICONS.chevRight}<span>المرحلة السابقة</span></button>
          <button id="nextStageBtn" class="btn-primary" ${state.readerIndex === list.length - 1 ? 'disabled style="opacity:0.4"' : ''}><span>المرحلة التالية</span>${window.ICONS.chevLeft}</button>
        </div>
      </div>
    `;

    document.getElementById('markDoneBtn').addEventListener('click', () => toggleStageDone(guide, st.id));
    const prevBtn = document.getElementById('prevStageBtn');
    const nextBtn = document.getElementById('nextStageBtn');
    if (state.readerIndex > 0) prevBtn.addEventListener('click', () => openStage(guide, state.readerIndex - 1));
    if (state.readerIndex < list.length - 1) nextBtn.addEventListener('click', () => openStage(guide, state.readerIndex + 1));
    const cBtn = document.getElementById('openCounterNow');
    if (cBtn) cBtn.addEventListener('click', () => { state.counterMode = st.counterMode; openTab('counter'); });
  }

  function renderCounter() {
    topTitle.textContent = 'العدّاد الذكي للأشواط';
    topSub.textContent = 'احسب أشواط الطواف والسعي بسهولة';
    backBtn.classList.add('hidden');

    const mode = state.counterMode;
    const count = state.counts[mode] || 0;
    const finished = count >= 7;

    let tip = '';
    if (mode === 'tawaf') {
      if (count === 0) tip = 'ابدأ من محاذاة الحجر الأسود واجعل الكعبة عن يسارك (خارج حِجر إسماعيل)، وقل: «بِسْمِ اللَّهِ، وَاللَّهُ أَكْبَرُ».';
      else if (count <= 3) tip = `أنت الآن في الشوط ${toAr(count)} — يُسنّ للرجال الرَّمَل (الإسراع قليلاً) في الأشواط الثلاثة الأولى إن تيسّر.`;
      else if (count < 7) tip = `أنت في الشوط ${toAr(count)} — ادعُ الله بما شئت، وبين الركن اليماني والحجر الأسود قل: ﴿رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً...﴾.`;
      else tip = `${window.ICONS.sparkle} تقبّل الله طوافك! أتممت ٧ أشواط كاملة — غطِّ كتفك الأيمن وتوجّه لصلاة ركعتي الطواف.`;
    } else {
      if (count === 0) tip = 'ابدأ من الصفا مستقبلاً الكعبة، وقل: ﴿إِنَّ الصَّفَا وَالمَرْوَةَ مِن شَعَائِرِ اللَّهِ﴾ ثم انطلق نحو المروة.';
      else if (count < 7) {
        const dir = (count % 2 === 1) ? 'من الصفا ← إلى المروة' : 'من المروة ← إلى الصفا';
        tip = `الشوط ${toAr(count)} (${dir}) — يُسنّ للرجال الهرولة بين العلمين الأخضرين.`;
      } else tip = `${window.ICONS.sparkle} تقبّل الله سعيك! أتممت ٧ أشواط وتنتهي عند المروة — انتقل الآن إلى الحلق أو التقصير.`;
    }

    const dots = Array.from({ length: 7 }, (_, i) => {
      const cls = finished ? 'all-done' : (i < count ? 'done' : '');
      return `<span class="${cls}">${i + 1}</span>`;
    }).join('');

    mainEl.innerHTML = `
      <div class="counter-switch">
        <button class="switch-btn ${mode === 'tawaf' ? 'active' : ''}" data-mode="tawaf">${window.ICONS.kaabaSm}<span>الطواف (7)</span></button>
        <button class="switch-btn ${mode === 'sai' ? 'active' : ''}" data-mode="sai">${window.ICONS.saiSm}<span>السعي (7)</span></button>
      </div>

      <div class="counter-stage">
        <div class="counter-dots">${dots}</div>
        <button id="tapCountBtn" class="counter-ring-btn ${finished ? 'finished' : ''}">
          <span class="counter-big-num">${count}</span>
          <span class="counter-of">مِنْ 7 أَشْوَاطٍ</span>
          <span class="counter-tap-hint">${finished ? 'تَمَّ بِحَمْدِ اللَّهِ' : 'اِضْغَطْ هُنَا بَعْدَ كُلِّ شَوْطٍ'}</span>
        </button>
        <div class="counter-tip">${tip}</div>
        <div class="counter-controls">
          <button id="undoCountBtn" class="btn-outline" ${count === 0 ? 'disabled style="opacity:0.45"' : ''}>${window.ICONS.undo}<span>تراجع (-1)</span></button>
          <button id="resetCountBtn" class="btn-outline">${window.ICONS.reset}<span>تصفير العدّاد</span></button>
        </div>
      </div>
    `;

    mainEl.querySelectorAll('.switch-btn').forEach((b) => {
      b.addEventListener('click', () => { state.counterMode = b.dataset.mode; persistSession(); renderCounter(); });
    });

    document.getElementById('tapCountBtn').addEventListener('click', () => {
      if (state.counts[mode] < 7) {
        state.counts[mode]++;
        saveJSON('rh_counts', state.counts);
        if (navigator.vibrate) navigator.vibrate(state.counts[mode] === 7 ? [40, 60, 80] : 25);
        renderCounter();
      }
    });
    document.getElementById('undoCountBtn').addEventListener('click', () => {
      if (state.counts[mode] > 0) {
        state.counts[mode]--;
        saveJSON('rh_counts', state.counts);
        renderCounter();
      }
    });
    document.getElementById('resetCountBtn').addEventListener('click', () => {
      state.counts[mode] = 0;
      saveJSON('rh_counts', state.counts);
      renderCounter();
    });
  }

  function renderTools() {
    topTitle.textContent = 'أدوات المعتمر والحاج';
    topSub.textContent = 'قائمة السفر · المحظورات · بياناتي · المصادر';
    backBtn.classList.add('hidden');

    const tabs = [
      { id: 'checklist', icon: window.ICONS.checklist, label: 'قائمة السفر' },
      { id: 'prohibitions', icon: window.ICONS.prohibitions, label: 'محظورات الإحرام' },
      { id: 'info', icon: window.ICONS.phoneCard, label: 'بياناتي والطوارئ' },
      { id: 'timeline', icon: window.ICONS.calendar, label: 'أيام الحج' },
      { id: 'sources', icon: window.ICONS.bookOpen, label: 'المصادر' }
    ];

    let body = '';
    if (state.toolsSub === 'checklist') {
      const allItems = window.CHECKLIST_GROUPS.flatMap((g) => g.items);
      const checkedCount = allItems.filter((it) => state.checklist[it.id]).length;
      const pct = Math.round((checkedCount / allItems.length) * 100);

      body += `
        <div class="checklist-progress">
          <div style="display:flex; justify-content:space-between; font-size:13.5px; font-weight:800;">
            <span>جاهزية السفر والحقيبة</span>
            <span style="color:var(--green);">${toAr(checkedCount)} مِنْ ${toAr(allItems.length)} (${toAr(pct)}٪)</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
        </div>
      `;

      window.CHECKLIST_GROUPS.forEach((g) => {
        body += `<div class="check-group"><h3>${g.title}</h3>`;
        g.items.forEach((it) => {
          const isCk = !!state.checklist[it.id];
          body += `
            <label class="check-item ${isCk ? 'checked' : ''}">
              <input type="checkbox" data-cid="${it.id}" ${isCk ? 'checked' : ''} />
              <span>${it.text}</span>
            </label>
          `;
        });
        body += '</div>';
      });

      body += `
        <div class="dua-card">
          <div class="dua-top"><span class="dua-when">دُعَاءُ السَّفَرِ (عِنْدَ الرُّكُوبِ)</span><span class="dua-tag">ذِكْرٌ مَأْثُورٌ</span></div>
          <div class="dua-body sm">
            اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، ﴿سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَٰذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ ۝ وَإِنَّا إِلَىٰ رَبِّنَا لَمُنقَلِبُونَ﴾، اللَّهُمَّ إِنَّا نَسْأَلُكَ فِي سَفَرِنَا هَٰذَا البِرَّ وَالتَّقْوَىٰ، وَمِنَ العَمَلِ مَا تَرْضَىٰ.
          </div>
        </div>
      `;
    } else if (state.toolsSub === 'prohibitions') {
      const p = window.PROHIBITIONS;
      body += `<h3 style="margin:4px 0 8px; color:var(--terracotta);">◆ المشتركة بين الرجال والنساء</h3>`;
      p.common.forEach((t) => { body += `<div class="prohib-item"><span class="prohib-x">${window.ICONS.xCircle}</span><span>${t}</span></div>`; });
      body += `<h3 style="margin:14px 0 8px; color:var(--terracotta);">◆ خاصة بالرجال فقط</h3>`;
      p.men.forEach((t) => { body += `<div class="prohib-item"><span class="prohib-x">${window.ICONS.xCircle}</span><span>${t}</span></div>`; });
      body += `<h3 style="margin:14px 0 8px; color:var(--terracotta);">◆ خاصة بالنساء فقط</h3>`;
      p.women.forEach((t) => { body += `<div class="prohib-item"><span class="prohib-x">${window.ICONS.xCircle}</span><span>${t}</span></div>`; });
      body += `<div class="allowed-box"><h4 style="display:flex;align-items:center;gap:6px;">${window.ICONS.checkCircle}<span>أمور مباحة في الإحرام</span></h4><p>${p.allowed}</p></div>`;
    } else if (state.toolsSub === 'info') {
      const info = state.pilgrimInfo;
      body += `
        <div class="field-group"><label>الاسم الكامل للمعتمر / الحاج</label><input id="fName" value="${escAttr(info.name)}" placeholder="مثال: الحاج محمد..." /></div>
        <div class="field-group"><label>فندق مكة ورقم الغرفة</label><input id="fMakkah" value="${escAttr(info.makkahHotel)}" placeholder="اسم الفندق + رقم الغرفة" /></div>
        <div class="field-group"><label>فندق المدينة / رقم المخيم في منى</label><input id="fMadinah" value="${escAttr(info.madinahMina)}" placeholder="الفندق أو رقم المخيم/المكتب" /></div>
        <div class="field-group"><label>رقم المرشد أو رئيس الفوج</label><input id="fGuide" type="tel" value="${escAttr(info.guidePhone)}" placeholder="00966..." /></div>
        <div id="guideCallWrap">${info.guidePhone ? `<a href="tel:${escAttr(info.guidePhone.replace(/\s+/g, ''))}" class="btn-primary" style="display:flex; width:100%; text-decoration:none; margin-bottom:12px;">${window.ICONS.phoneCard}<span>اتصال مباشر بالمرشد (${escAttr(info.guidePhone)})</span></a>` : ''}</div>
        <p style="font-size:12px; color:var(--green); text-align:center; font-weight:700;">✓ تُحفظ بياناتك تلقائياً على هاتفك بدون إنترنت</p>
        <h3 style="margin:16px 0 6px; color:var(--terracotta); font-size:15px;">◆ أرقام الطوارئ في السعودية (اضغط للاتصال)</h3>
        <div class="emg-grid">
          <a class="emg-link" href="tel:911"><span class="num">911</span><span class="lbl">الطوارئ الموحد</span></a>
          <a class="emg-link" href="tel:997"><span class="num">997</span><span class="lbl">الإسعاف / الهلال الأحمر</span></a>
          <a class="emg-link" href="tel:1966"><span class="num">1966</span><span class="lbl">عناية ضيوف الرحمن</span></a>
          <a class="emg-link" href="tel:937"><span class="num">937</span><span class="lbl">الاستشارات الطبية</span></a>
        </div>
      `;
    } else if (state.toolsSub === 'timeline') {
      body += `<h3 style="margin:2px 0 10px; color:var(--heading);">خريطة أيام الحج (٨ إلى ١٣ ذو الحجة)</h3>`;
      window.HAJJ_TIMELINE.forEach((d) => {
        body += `<div class="timeline-card"><div class="tl-badge">${d.day}</div><div class="tl-body"><strong>${d.title}</strong><p>${d.desc}</p></div></div>`;
      });
    } else if (state.toolsSub === 'sources') {
      body += `
        <div class="steps-box">
          <h3 style="color:var(--terracotta); margin-bottom:10px; font-size:16px;">◆ المصادر الشرعية المعتمدة</h3>
          <ul>
            <li><strong>القرآن الكريم</strong> — الآيات الواردة في شعائر العمرة والحج.</li>
            <li><strong>صحيح البخاري وصحيح مسلم</strong> — صفة عمرة وحجة النبي ﷺ وأذكاره.</li>
            <li><strong>سنن أبي داود وجامع الترمذي</strong> — مع الاعتماد على ما صحّحه أهل الحديث.</li>
            <li><strong>كتاب «التحقيق والإيضاح»</strong> للشيخ عبد العزيز بن باز رحمه الله.</li>
          </ul>
        </div>
        <div class="tanbih-card">
          <div class="tanbih-divider"><span class="line"></span><span class="lbl">منهجية الأدعية</span><span class="line"></span></div>
          <p>نُميّز بوضوح بين <strong>الذكر المأثور</strong> الثابت عن النبي ﷺ، وبين <strong>الدعاء العام المقترح</strong> للاستئناس — ولك أن تدعو الله بما يفتح به عليك وبأي لغة.</p>
        </div>
      `;
    }

    mainEl.innerHTML = `
      <div class="sub-tabs">
        ${tabs.map((t) => `<button class="sub-tab ${state.toolsSub === t.id ? 'active' : ''}" data-sub="${t.id}">${t.icon}<span>${t.label}</span></button>`).join('')}
      </div>
      ${body}
    `;

    mainEl.querySelectorAll('.sub-tab').forEach((b) => {
      b.addEventListener('click', () => { state.toolsSub = b.dataset.sub; persistSession(); renderTools(); });
    });

    if (state.toolsSub === 'checklist') {
      mainEl.querySelectorAll('input[data-cid]').forEach((cb) => {
        cb.addEventListener('change', () => {
          state.checklist[cb.dataset.cid] = cb.checked;
          saveJSON('rh_checklist', state.checklist);
          renderTools();
        });
      });
    }

    if (state.toolsSub === 'info') {
      const bindField = (id, key) => {
        const el = document.getElementById(id);
        el.addEventListener('input', () => {
          state.pilgrimInfo[key] = el.value;
          saveJSON('rh_info', state.pilgrimInfo);
          if (key === 'guidePhone') {
            const wrap = document.getElementById('guideCallWrap');
            const clean = el.value.trim();
            wrap.innerHTML = clean
              ? `<a href="tel:${escAttr(clean.replace(/\s+/g, ''))}" class="btn-primary" style="display:flex; width:100%; text-decoration:none; margin-bottom:12px;">${window.ICONS.phoneCard}<span>اتصال مباشر بالمرشد (${escAttr(clean)})</span></a>`
              : '';
          }
        });
      };
      bindField('fName', 'name');
      bindField('fMakkah', 'makkahHotel');
      bindField('fMadinah', 'madinahMina');
      bindField('fGuide', 'guidePhone');
    }
  }

  function render() {
    setActiveNav(state.tab);
    if (brandMark) brandMark.classList.toggle('hidden', !!state.readerGuide);
    if (state.readerGuide) {
      renderReader();
    } else if (state.tab === 'home') {
      renderHome();
    } else if (state.tab === 'umrah' || state.tab === 'hajj') {
      renderStageList(state.tab);
    } else if (state.tab === 'counter') {
      renderCounter();
    } else {
      renderTools();
    }
  }

  // ============ GLOBAL EVENT HANDLERS ============
  document.querySelectorAll('.nav-tab').forEach((b) => {
    b.addEventListener('click', () => openTab(b.dataset.tab));
  });

  backBtn.addEventListener('click', () => {
    state.readerGuide = null;
    persistSession();
    render();
  });

  document.getElementById('fontPlusBtn').addEventListener('click', () => {
    state.fontScale = Math.min(1.45, +(state.fontScale + 0.15).toFixed(2));
    saveJSON('rh_scale', state.fontScale);
    applyPrefs();
  });

  document.getElementById('fontMinusBtn').addEventListener('click', () => {
    state.fontScale = Math.max(0.9, +(state.fontScale - 0.15).toFixed(2));
    saveJSON('rh_scale', state.fontScale);
    applyPrefs();
  });

  document.getElementById('themeBtn').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('rh_theme', state.theme);
    applyPrefs();
  });

  document.getElementById('closeInstallModal').addEventListener('click', () => installModal.classList.add('hidden'));
  installModal.addEventListener('click', (e) => { if (e.target === installModal) installModal.classList.add('hidden'); });

  // Touch swipe navigation inside Stage Reader!
  let touchStartX = 0, touchStartY = 0;
  mainEl.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
  }, { passive: true });
  mainEl.addEventListener('touchend', (e) => {
    if (!state.readerGuide) return;
    const dx = e.changedTouches[0].screenX - touchStartX;
    const dy = e.changedTouches[0].screenY - touchStartY;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      const list = state.readerGuide === 'umrah' ? window.UMRAH_STAGES : window.HAJJ_STAGES;
      // In RTL: swiping right advances to next stage, swiping left goes back
      if (dx > 0 && state.readerIndex < list.length - 1) openStage(state.readerGuide, state.readerIndex + 1);
      else if (dx < 0 && state.readerIndex > 0) openStage(state.readerGuide, state.readerIndex - 1);
    }
  }, { passive: true });

  // Capture Android/Chrome native install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredPrompt = e;
    if (state.tab === 'home') renderHome();
  });

  // Register Offline Service Worker immediately for fast offline readiness
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) location.reload();
    });
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then((reg) => {
        if (reg.active) {
          state.offlineReady = true;
          if (state.tab === 'home' && !state.readerGuide) {
            topSub.textContent = 'دليل العمرة والحج · جاهز بلا إنترنت ✓';
          }
        }
        return navigator.serviceWorker.ready;
      })
      .then(() => {
        state.offlineReady = true;
        if (state.tab === 'home' && !state.readerGuide) {
          topSub.textContent = 'دليل العمرة والحج · جاهز بلا إنترنت ✓';
        }
      })
      .catch(() => {});
  }

  // Optional hash deep-link support (e.g. #umrah, #umrah/5, #hajj/8, #counter, #tools:checklist)
  function applyHash() {
    const raw = (location.hash || '').replace(/^#/, '');
    if (!raw) return;
    if (raw.startsWith('tools:')) {
      state.tab = 'tools';
      state.toolsSub = raw.split(':')[1] || 'checklist';
    } else if (raw.includes('/')) {
      const [g, idx] = raw.split('/');
      if (g === 'umrah' || g === 'hajj') {
        const list = g === 'umrah' ? window.UMRAH_STAGES : window.HAJJ_STAGES;
        state.tab = g;
        state.readerGuide = g;
        state.readerIndex = Math.max(0, Math.min((parseInt(idx, 10) || 1) - 1, list.length - 1));
      }
    } else if (['home', 'umrah', 'hajj', 'counter', 'tools'].includes(raw)) {
      state.tab = raw;
      state.readerGuide = null;
    }
  }

  applyHash();
  applyPrefs();
  render();
})();
