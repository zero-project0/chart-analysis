(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const norm = value => String(value).normalize('NFKC').toLowerCase().replace(/[〜～]/g, '~').replace(/\s/g, '');
  const chartCodes = ['hot100', 'stsongs', 'dlsongs'];
  const chartNames = ['Hot 100', 'Streaming Songs', 'Download Songs'];
  const chartColors = ['#0071ba', '#0a807e', '#af6329'];
  const yearEndCharts = [
    ['hot100', 'Hot 100', '曲'],
    ['hot_albums', 'Hot Albums', '作品'],
    ['artist', 'Artist 100', ''],
    ['stsongs', 'Streaming', '曲'],
    ['dlsongs', 'Download', '曲']
  ];
  const photos = new Map((window.ARTIST_PHOTOS || []).map(item => [norm(item.artist), item.image]));
  const jackets = new Map((window.SONG_JACKETS || []).filter(item => item.album)
    .map(item => [norm(item.artist) + '|' + norm(item.album), item.image]));
  const types = {SINGLE: 'シングル', EP: 'EP', ALBUM: 'アルバム', COMPILATION: 'コンピレーション'};
  const dashboards = new Map();
  const artwork = new Map();
  const posterBackgrounds = new WeakMap();
  const params = new URLSearchParams(location.search);
  const canvas = $('reviewCanvas');
  const ctx = canvas.getContext('2d');
  const photoControls = $('reviewPhotoControls');
  const photoInputs = ['reviewPhotoX', 'reviewPhotoY', 'reviewPhotoScale'].map($);
  const photoDefaults = [0, 0, 100];
  const photoSettings = new Map();
  let redrawPhoto;
  let groups = [], calendar, selected, pages = [], listLimit = 40, revision = 0;
  $('reviewYear').value = params.get('year') === '2025' ? '2025' : '2026';
  const layout = $('reviewLayout');
  layout.value = params.get('layout') === 'poster' ? 'poster' : 'standard';

  function updateReviewUrl(group, year) {
    const query = new URLSearchParams({artist: group.name, scope: group.scope, year});
    if (layout.value === 'poster') query.set('layout', 'poster');
    history.replaceState(null, '', '?' + query);
  }

  async function json(path) {
    const response = await fetch(path, {cache: 'no-cache'});
    if (!response.ok) throw Error(path);
    return response.json();
  }

  let yearEndData;
  function loadYearEnd() {
    yearEndData ??= json('annual-review-year-end.json?v=artist-group-rank').then(data => data.years).catch(error => {
      console.error('Year End', error);
      yearEndData = undefined;
      return {};
    });
    return yearEndData;
  }

  function loadChart(scope, code) {
    const key = scope + '|' + code;
    if (!dashboards.has(key)) {
      const files = window.CHART_DATA_MANIFEST[key];
      const pending = files.reduce((chain, src) => chain.then(() => new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = () => reject(Error(src));
        document.head.append(script);
      })), Promise.resolve()).then(() => window.CHART_DASHBOARDS[scope][code]);
      dashboards.set(key, pending.catch(error => {
        dashboards.delete(key);
        throw error;
      }));
    }
    return dashboards.get(key);
  }

  function image(src) {
    if (!src) return Promise.resolve(null);
    if (!artwork.has(src)) {
      artwork.set(src, new Promise(resolve => {
        const img = new Image();
        const timeout = setTimeout(() => resolve(null), 6000);
        const finish = result => { clearTimeout(timeout); resolve(result); };
        img.crossOrigin = 'anonymous';
        img.onload = () => finish(img);
        img.onerror = () => finish(null);
        img.src = src;
      }));
    }
    return artwork.get(src);
  }

  async function releaseCover(release) {
    const cover = /^(?:https:\/\/i\.scdn\.co\/image\/[a-z0-9]+|jacket-assets\/releases\/[a-f0-9]{24}\.jpg)$/i.test(release.cover || '') ? release.cover : '';
    const local = release.groups.map(name => jackets.get(norm(name) + '|' + norm(release.title))).find(Boolean);
    return await image(cover) || image(local);
  }

  function renderList() {
    const query = norm($('reviewSearch').value);
    const matches = groups.filter(group => group.keys.some(key => key.includes(query)));
    $('reviewMatchCount').textContent = matches.length + '組';
    $('reviewGroups').replaceChildren(...matches.slice(0, listLimit).map(group => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = group.name;
      button.setAttribute('aria-pressed', String(group === selected));
      button.onclick = () => { $('reviewDirectory').open = false; selectGroup(group); };
      li.append(button);
      return li;
    }));
    $('reviewMore').hidden = matches.length <= listLimit;
  }

  function weekly(dashboard, group, year) {
    const artist = dashboard.artistDetails.find(row => norm(row.artist) === group.keys[0])
      || dashboard.artistDetails.find(row => group.keys.includes(norm(row.artist)));
    const cumulative = artist?.weeklyCumulative?.[year] || [];
    return new Map((dashboard.publicationDates[year] || []).map((date, index) => [
      date, Math.max(0, (cumulative[index] || 0) - (cumulative[index - 1] || 0))
    ]));
  }

  function boysPlacement(domestic, korean, group, year) {
    if (domestic.latestDate !== korean.latestDate) return null;
    const total = artist => artist.weeklyCumulative?.[year]?.at(-1) || 0;
    const classification = window.CHART_GROUP_CLASSIFICATION;
    const kpopNames = new Set([...classification.kpopArtists, ...korean.artistDetails.map(row => row.artist)]);
    const domesticBoys = domestic.artistDetails.filter(row =>
      !kpopNames.has(row.artist) || classification.groups[row.artist] === 'boys');
    const koreanBoys = korean.artistDetails.filter(row => classification.groups[row.artist] === 'boys');
    const field = new Map([...domesticBoys, ...koreanBoys].map(row => [norm(row.artist), row]));
    const artist = group.keys.map(key => field.get(key)).find(Boolean);
    const appearances = artist ? total(artist) : 0;
    return appearances ? 1 + [...field.values()].filter(row => total(row) > appearances).length : null;
  }

  function paginate(releases, year) {
    const jan = year + '-01-01', jul = year + '-07-01', end = Number(year) + 1 + '-01-01';
    if (releases.length <= 20) return [{releases, start: jan, end, label: ''}];
    return [[jan, jul, '上半期'], [jul, end, '下半期']].flatMap(([start, endDate, label]) => {
      const items = releases.filter(row => row.date >= start && row.date < endDate);
      const count = Math.max(1, Math.ceil(items.length / 20));
      return Array.from({length: count}, (_, index) => ({
        releases: items.slice(index * 20, index * 20 + 20),
        start, end: endDate, label: count === 1 ? label : label + ' ' + (index + 1) + '/' + count
      }));
    });
  }

  async function selectGroup(group) {
    selected = group;
    const token = ++revision;
    const year = $('reviewYear').value;
    updateReviewUrl(group, year);
    renderList();
    $('reviewResult').hidden = true;
    $('reviewStatus').textContent = group.name + 'の年間まとめを読み込み中…';
    try {
      const charts = await Promise.all(chartCodes.map(code => loadChart(group.scope, code)));
      if (token !== revision) return;
      const releases = calendar.releases.filter(row => row.date.startsWith(year)
        && row.groups.some(name => group.keys.includes(norm(name)))).sort((a, b) => a.date.localeCompare(b.date));
      const coverage = calendar.artists.find(row => group.keys.includes(norm(row.name)));
      pages = paginate(releases, year).map(page => ({
        ...page, group, year, releaseCount: releases.length, coverage, dashboards: charts,
        charts: charts.map(chart => weekly(chart, group, year))
      }));
      $('reviewPage').replaceChildren(...pages.map((page, index) => new Option(page.label || '年間', index)));
      $('reviewPageLabel').hidden = pages.length === 1;
      $('reviewName').textContent = group.name + ' · ' + year;
      $('reviewName').href = 'index.html#' + new URLSearchParams({artist: group.name, scope: group.scope, chart: 'hot100'});
      const profile = coverage?.profile;
      $('reviewProfile').hidden = !profile;
      if (profile) {
        $('reviewProfileInfo').textContent = [profile.agency, profile.members?.join('、')].filter(Boolean).join(' · ');
        $('reviewOfficialSite').href = profile.website;
      }
      await showPage();
    } catch (error) {
      if (token === revision) $('reviewStatus').textContent = 'データを読み込めませんでした。グループを選び直してください。';
      console.error(error);
    }
  }

  function label(value, x, y, size, color = '#1d1d1f', {bold = false, align = 'left', max = 1100, anchorBottom = false} = {}) {
    ctx.font = (bold ? '700 ' : '') + size + 'px Meiryo, Arial, sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.fillText(value, x, anchorBottom ? y - ctx.measureText(value).actualBoundingBoxDescent : y, max);
  }

  function box(x, y, width, height, fill, radius = 0, border) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    if (border) { ctx.strokeStyle = border; ctx.stroke(); }
  }

  function line(x1, y1, x2, y2, color) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function picture(img, x, y, size) {
    box(x, y, size, size, '#e9edf2', 8);
    if (!img) return;
    const crop = Math.min(img.naturalWidth, img.naturalHeight);
    ctx.save();
    ctx.clip();
    ctx.drawImage(img, (img.naturalWidth - crop) / 2, (img.naturalHeight - crop) / 2, crop, crop, x, y, size, size);
    ctx.restore();
  }

  function wrap(title, width, size = 23) {
    ctx.font = '700 ' + size + 'px Meiryo, Arial, sans-serif';
    const lines = [''];
    const tokens = title.match(/[A-Za-z0-9][A-Za-z0-9!?'’._-]*|./gu) || [];
    for (const token of tokens) {
      const pieces = ctx.measureText(token).width > width ? [...token] : [token];
      for (const piece of pieces) {
        if (ctx.measureText(lines.at(-1) + piece).width <= width) lines[lines.length - 1] += piece;
        else lines.push(piece.trimStart());
      }
    }
    if (lines.length > 3) {
      while (ctx.measureText(lines[2] + '…').width > width) lines[2] = lines[2].slice(0, -1);
      lines[2] += '…';
    }
    return lines.slice(0, 3);
  }

  function yearEndCaption(title, width) {
    ctx.font = '700 15px Meiryo, Arial, sans-serif';
    if (ctx.measureText(title).width <= width) return title;
    const letters = [...title];
    while (ctx.measureText(letters.join('') + '…').width > width) letters.pop();
    return letters.join('') + '…';
  }

  function drawYearEnd(entries, y = 74, fullWidth = false) {
    const width = fullWidth ? 1104 : Math.max(187, entries.length * 143 + 9);
    const column = fullWidth ? (width - 9) / entries.length : 143;
    const x = 1152 - width;
    box(x, y, width, 127, '#f6f8f7', 12, '#d8ded9');
    label('Year End', x + 14, y + 7, 19, '#11110f', {bold: true});
    if (entries.length > 1) {
      label('指標別の最高順位', x + width - 14, y + 10, 12, '#64645f', {align: 'right'});
    }
    entries.forEach(({name, unit, record, cover}, index) => {
      const cell = x + 4 + index * column;
      const inset = cell + 10;
      const groupRank = record.boysRank ? 'ボーイズグループ ' + record.boysRank + '位' : '';
      if (index) line(cell, y + 32, cell, y + 114, '#d8ded9');
      if (fullWidth) {
        label(name, inset, y + 27, 17, '#64645f', {bold: true, max: column - 18});
        if (cover) picture(cover, inset, y + 48, 69);
        const detailsX = inset + (cover ? 81 : 0);
        const detailsWidth = cell + column - detailsX - 10;
        label(record.rank + '位', detailsX, y + 47, 33, '#00658e', {bold: true, max: detailsWidth});
        if (unit) {
          label(record.count + unit, detailsX, y + 84, 15, '#64645f');
          label(yearEndCaption(record.title, detailsWidth), detailsX, y + 103, 15, '#11110f', {bold: true});
        } else if (groupRank) {
          label(groupRank, detailsX, y + 90, 14, '#00658e', {bold: true, max: detailsWidth});
        }
        return;
      }
      label(name, inset, y + 30, 15, '#64645f', {max: column - 18});
      if (cover) picture(cover, inset, y + 50, 54);
      const rankX = inset + (cover ? 63 : 0);
      label(record.rank + '位', rankX, y + 53, 26, '#00658e', {bold: true, max: cell + column - 8 - rankX});
      if (unit) label(record.count + unit, rankX, y + 83, 14, '#64645f');
      if (unit) {
        const captionWidth = (entries.length === 1 ? width : column) - 24;
        label(yearEndCaption(record.title, captionWidth), inset, y + 106, 15, '#11110f', {bold: true});
      } else if (groupRank) {
        label(groupRank, inset, y + 106, 13, '#00658e', {bold: true, max: column - 18});
      }
    });
    return x;
  }

  function photoKey(group) {
    return 'annual-review-photo:' + group.scope + ':' + group.name;
  }

  function loadPhotoSettings(group) {
    const key = photoKey(group);
    if (!photoSettings.has(key)) {
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(saved) && saved.length === photoInputs.length) {
          photoSettings.set(key, saved.map((value, i) => Number.isFinite(value)
            ? Math.max(Number(photoInputs[i].min), Math.min(Number(photoInputs[i].max), value))
            : photoDefaults[i]));
        }
      } catch { /* The controls work when storage is unavailable. */ }
    }
    return photoSettings.get(key) || photoDefaults;
  }

  function changePhotoSettings(values) {
    if (!redrawPhoto) return;
    const key = photoKey(selected);
    photoSettings.set(key, values);
    try { localStorage.setItem(key, JSON.stringify(values)); } catch { /* Keep the session setting. */ }
    redrawPhoto(values);
  }

  function gaussianPass(input, output, width, height, weights, vertical) {
    const radius = (weights.length - 1) / 2;
    const stride = vertical ? width * 4 : 4;
    const top = vertical ? radius : 0;
    for (let y = top; y < height - top; y++) {
      for (let x = radius; x < width - radius; x++) {
        const pixel = (y * width + x) * 4;
        for (let channel = 0; channel < 3; channel++) {
          const index = pixel + channel;
          let value = 0;
          for (let offset = -radius; offset <= radius; offset++) {
            value += input[index + offset * stride] * weights[offset + radius];
          }
          output[index] = value;
        }
      }
    }
  }

  function posterBackground(portrait, width, height) {
    const cached = posterBackgrounds.get(portrait);
    if (cached?.width === width && cached.height === height) return cached;

    // A Gaussian blur on a quarter-size copy keeps the save canvas independent of Canvas filters.
    const scale = 4, sigma = 4, radius = sigma * 3, padding = radius + 1;
    const innerWidth = Math.ceil(width / scale), innerHeight = Math.ceil(height / scale);
    const image = document.createElement('canvas');
    image.width = innerWidth + 2 * padding;
    image.height = innerHeight + 2 * padding;
    const source = image.getContext('2d');
    const cover = Math.max(image.width / portrait.naturalWidth, image.height / portrait.naturalHeight);
    const coverWidth = portrait.naturalWidth * cover, coverHeight = portrait.naturalHeight * cover;
    source.fillStyle = '#101c30';
    source.fillRect(0, 0, image.width, image.height);
    source.imageSmoothingQuality = 'high';
    source.drawImage(portrait, (image.width - coverWidth) / 2, (image.height - coverHeight) / 2, coverWidth, coverHeight);

    const pixels = source.getImageData(0, 0, image.width, image.height);
    const horizontal = new Float32Array(pixels.data.length);
    const kernel = Array.from({length: 2 * radius + 1}, (_, i) => Math.exp(-0.5 * ((i - radius) / sigma) ** 2));
    const weightSum = kernel.reduce((sum, weight) => sum + weight, 0);
    const weights = kernel.map(weight => weight / weightSum);
    gaussianPass(pixels.data, horizontal, image.width, image.height, weights, false);
    gaussianPass(horizontal, pixels.data, image.width, image.height, weights, true);
    source.putImageData(pixels, 0, 0);
    const background = {image, padding, innerWidth, innerHeight, width, height};
    posterBackgrounds.set(portrait, background);
    return background;
  }

  function drawPosterHeader(group, year, cutoff, portrait, totals, placements, bottom, photo = photoDefaults) {
    const navy = '#101c30', lime = '#e5fa9a';
    const x = 40, y = 28, width = 1120, height = bottom - y - 13;
    const hasTotals = totals.some(Boolean);
    box(x, y, width, height, navy, 18);
    if (portrait) {
      ctx.save();
      ctx.clip();
      const {image, padding, innerWidth, innerHeight} = posterBackground(portrait, width, height);
      ctx.drawImage(image, padding, padding, innerWidth, innerHeight, x, y, width, height);

      const [horizontal, vertical, zoom] = photo;
      const fittedWidth = Math.min(width, height * portrait.naturalWidth / portrait.naturalHeight);
      const photoWidth = zoom <= 100 ? fittedWidth * zoom / 100
        : fittedWidth + (width - fittedWidth) * (zoom - 100) / (Number(photoInputs[2].max) - 100);
      const photoHeight = photoWidth * portrait.naturalHeight / portrait.naturalWidth;
      const offsetX = horizontal / 100 * (width - photoWidth) / 2;
      const offsetY = vertical / 100 * Math.max(Math.abs(height - photoHeight) / 2, height * .18);
      ctx.drawImage(portrait, x + (width - photoWidth) / 2 + offsetX, y + (height - photoHeight) / 2 + offsetY, photoWidth, photoHeight);

      const shade = ctx.createLinearGradient(0, y, 0, y + height);
      shade.addColorStop(0, 'rgba(16,28,48,.65)');
      shade.addColorStop(.27, 'rgba(16,28,48,0)');
      shade.addColorStop(.60, 'rgba(16,28,48,0)');
      shade.addColorStop(1, 'rgba(16,28,48,.90)');
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, width, height);
      ctx.restore();
    }
    const yearInk = group.name === 'WILD BLUE' ? '#a9d9ff' : lime;
    // Split the title into a bold year and a lighter editorial line, without a badge.
    ctx.save();
    ctx.shadowColor = navy;
    ctx.shadowBlur = 8;
    label(year, 72, 49, 53, yearInk, {bold: true});
    const reviewX = 72 + ctx.measureText(year).width + 14;
    ctx.font = 'italic 600 24px Georgia, serif';
    ctx.fillStyle = '#f1f5ff';
    ctx.fillText('in Review', reviewX, 76);
    ctx.restore();
    line(76, 113, 111, 107, yearInk);
    line(116, 106, 128, 104, yearInk);
    if (cutoff) {
      ctx.save();
      ctx.shadowColor = navy;
      ctx.shadowBlur = 7;
      label(cutoff.replaceAll('-', '.') + ' 公開分まで', 1128, 54, 16, '#fff',
        {align: 'right', bold: true});
      ctx.restore();
    }
    ctx.save();
    ctx.shadowColor = navy;
    ctx.shadowBlur = 7;
    const textBottom = y + height - 22;
    const visible = chartNames.map((name, index) => ({name, index})).filter(({index}) => totals[index]);
    const step = visible.length === 3 ? 164 : 208;
    const chartX = 1129 - visible.length * step;
    const nameX = 72, nameWidth = (hasTotals ? chartX - 24 : 1128) - nameX;
    const preferredNameSize = hasTotals ? 72 : 90;
    ctx.font = '700 ' + preferredNameSize + 'px Meiryo, Arial, sans-serif';
    const nameSize = Math.floor(preferredNameSize * Math.min(1, nameWidth / ctx.measureText(group.name).width));
    label(group.name, nameX, textBottom, nameSize, '#fff', {bold: true, max: nameWidth, anchorBottom: true});
    if (hasTotals) {
      const totalBottom = textBottom - (placements.some(Boolean) ? 22 : 0);
      visible.forEach(({name, index: i}, column) => {
        const columnX = chartX + column * step;
        label(name, columnX, totalBottom - 32, 14, '#fff', {bold: true, anchorBottom: true});
        label(totals[i] + '回', columnX, totalBottom, 28, lime, {bold: true, anchorBottom: true});
        if (placements[i]) label('ボーイズグループ ' + placements[i] + '位', columnX, textBottom, 14, '#fff',
          {bold: true, max: 196, anchorBottom: true});
      });
    }
    ctx.restore();
  }

  function draw(page, portrait, covers, yearEndEntries, poster, placements) {
    const {group, year, releases, charts, start, end, coverage} = page;
    const blue = '#00658e', muted = '#64645f', dark = '#11110f', edge = '#d8d8d0';
    const totals = charts.map(chart => [...chart.values()].reduce((sum, count) => sum + count, 0));
    const chartDates = [...new Set(charts.flatMap(chart => [...chart.keys()]))].sort();
    const cutoff = chartDates.at(-1);
    const activeDates = chartDates.filter(date => date >= start && date < end && charts.some(chart => chart.get(date)));
    const hasCharts = activeDates.length > 0;
    const hasTimeline = hasCharts || releases.length > 0;
    const singleLane = poster && !hasCharts && releases.length > 0 && releases.length <= 5;
    const axis = singleLane ? 463 : hasCharts ? 398 : 600;
    // WILD BLUE's members are staggered vertically in the source portrait.
    const tallPortrait = portrait && group.name === 'WILD BLUE' && !hasCharts && releases.length <= 10;
    const headerBottom = poster ? (tallPortrait ? 568 : 400 + (totals.some(Boolean) ? 74 : 0))
      : yearEndEntries.length ? 208 : portrait ? 190 : 178;
    const yearEndY = headerBottom + 9;
    const timelineHeader = headerBottom + (poster && yearEndEntries.length ? 144 : 0);
    const compactReleases = poster && (hasCharts || releases.length > 12);
    const top = timelineHeader + (poster ? 57 : 70), gap = singleLane ? 116 : compactReleases ? 84 : 124;
    const startTime = Date.parse(start), duration = Date.parse(end) - startTime;
    const activeGaps = activeDates.slice(1).map((date, i) => Date.parse(date) - Date.parse(activeDates[i]));
    const chartHeight = activeGaps.length ? Math.ceil((poster ? 15 : 23) * duration / Math.min(...activeGaps)) : 0;
    const releaseHeight = Math.ceil(releases.length / (singleLane ? 1 : 2)) * gap;
    const contentBottom = hasTimeline ? top + Math.max(poster ? 400 : 370, chartHeight, releaseHeight) : top;
    const compactFooter = hasTimeline ? contentBottom + (hasCharts ? 48 : 21) : timelineHeader + 58;
    const shortPoster = poster && compactFooter + 92 <= 1480;
    const standardBottom = 1440;
    const extraHeight = poster && !shortPoster ? Math.max(0, contentBottom - standardBottom) : 0;
    const bottom = poster && !shortPoster ? standardBottom + extraHeight : contentBottom;
    const footer = poster
      ? shortPoster ? compactFooter : 1508 + extraHeight
      : hasTimeline ? bottom + (hasCharts ? 52 : 14) : headerBottom + 58;
    const yFor = date => top + (Date.parse(date) - startTime) / duration * (bottom - top);
    const md = date => date.slice(5).replace('-', '/');

    canvas.height = footer + (poster ? 92 : 94);
    box(0, 0, canvas.width, canvas.height, '#f6f5f0');
    box(24, 20, 1152, canvas.height - 40, '#fff', 26, edge);
    if (poster) {
      redrawPhoto = values => drawPosterHeader(group, year, cutoff, portrait, totals, placements, headerBottom, values);
      redrawPhoto(loadPhotoSettings(group));
      if (yearEndEntries.length) drawYearEnd(yearEndEntries, yearEndY, true);
    } else {
    box(49, 45, 5, 25, '#b8ff25', 2);
    label(year + ' in Review', 65, 44, 19, dark, {bold: true});
    if (cutoff) label(cutoff.replaceAll('-', '.') + ' 公開分まで', 1148, 48, 16, muted, {align: 'right'});
    if (portrait) picture(portrait, 48, 78, 94);
    const titleX = portrait ? 164 : 48;
    const yearEndX = yearEndEntries.length ? drawYearEnd(yearEndEntries) : 1152;
    const nameWidth = yearEndX - titleX - 16;
    let nameSize = 44;
    ctx.font = '700 ' + nameSize + 'px Meiryo, Arial, sans-serif';
    while (nameSize > 22 && ctx.measureText(group.name).width > nameWidth) {
      ctx.font = '700 ' + --nameSize + 'px Meiryo, Arial, sans-serif';
    }
    label(group.name, titleX, 79, nameSize, blue, {bold: true, max: nameWidth});
    label(year + '年', titleX, 131, 30, dark, {bold: true});
    }
    line(48, timelineHeader, 1152, timelineHeader, edge);
    label('リリース', 48, timelineHeader + 15, 21, blue, {bold: true});
    const releaseNote = page.releaseCount ? page.releaseCount + '作品' : coverage?.idConfirmed ? '掲載作品なし' : 'リリース情報は未確認';
    label(releaseNote + (page.label ? '  ／  ' + page.label : ''), 146, timelineHeader + 17, 18, muted);
    if (hasTimeline) line(axis, top, axis, bottom, '#9aacc5');
    const chartDateX = 830;
    for (let month = 1; hasTimeline && month <= 12; month++) {
      const date = year + '-' + String(month).padStart(2, '0') + '-01';
      if (date < start || date >= end) continue;
      const y = yFor(date);
      if (hasCharts) {
        line(48, y, chartDateX - 7, y, '#e6ebf1');
        line(880, y, 1152, y, '#e6ebf1');
      }
      line(axis - 5, y, axis + 6, y, '#9aacc5');
      label(month + '月', axis + (singleLane ? -14 : 8), y - (hasCharts ? 20 : 10), 16, muted,
        {bold: true, align: singleLane ? 'right' : 'left'});
    }

    const coverSize = singleLane ? 102 : compactReleases ? 66 : 88;
    for (const left of singleLane ? [false] : [true, false]) {
      const items = releases.map((row, index) => ({row, cover: covers[index]}))
        .filter((_, index) => singleLane || (index % 2 === 0) === left);
      const positions = items.map(({row}, index) => Math.max(top, yFor(row.date) - coverSize / 2, index * gap + top));
      for (let i = 1; i < positions.length; i++) positions[i] = Math.max(positions[i], positions[i - 1] + gap);
      for (let i = positions.length - 1; i >= 0; i--) positions[i] = Math.min(positions[i], (positions[i + 1] ?? bottom) - gap);
      items.forEach(({row, cover}, index) => {
        const y = positions[index], dateY = yFor(row.date);
        const photoX = left ? axis - coverSize - 25 : axis + 50;
        const textX = left ? photoX - 15 : photoX + coverSize + 15;
        const endX = left ? photoX + coverSize : photoX;
        line(axis, dateY, endX, y + coverSize / 2, '#b5c2d4');
        box(axis - 4, dateY - 4, 8, 8, blue, 4);
        picture(cover, photoX, y, coverSize);
        const align = left ? 'right' : 'left';
        const textWidth = left ? textX - 48 : (hasCharts ? 802 : 1152) - textX;
        const nameSize = singleLane ? 25 : compactReleases ? 18 : 23, leading = compactReleases ? 16 : 24;
        const titleY = y + (compactReleases ? 19 : 25);
        label(md(row.date), textX, y, compactReleases ? 17 : 22, blue, {bold: true, align});
        const lines = wrap(row.title, textWidth, nameSize);
        lines.forEach((value, i) => label(value, textX, titleY + i * leading, nameSize, dark, {bold: true, align}));
        const type = types[row.type] || '';
        const upcoming = row.date > calendar.meta.checkedAt.slice(0, 10);
        label(type + (upcoming ? ' · 配信予定' : ''), textX, titleY + 2 + lines.length * leading, compactReleases ? 13 : 16, muted, {align, max: textWidth});
      });
    }

    if (hasCharts) {
      line(817, timelineHeader + 12, 817, bottom, edge);
      const indices = totals.map((value, i) => value ? i : -1).filter(i => i >= 0);
      const columns = indices.map((_, i) => 890 + i * 262 / indices.length);
      const names = ['Hot 100', 'Streaming', 'Download'];
      label('公開日', chartDateX, timelineHeader + 17, 16, muted);
      columns.forEach((x, i) => {
        label(names[indices[i]], x, timelineHeader + 13, 16, chartColors[indices[i]], {bold: true, max: 262 / indices.length - 4});
      });
      activeDates.forEach(date => {
        const y = yFor(date);
        const fontSize = poster ? 13 : 16;
        label(md(date), chartDateX, y - fontSize / 2, fontSize, muted);
        columns.forEach((x, i) => {
          const count = charts[indices[i]].get(date);
          if (!count) return;
          if (!poster) label(String(count), x, y - 8.5, 17, dark, {bold: true});
          const barStart = x + (poster ? 0 : 32);
          const barWidth = (columns[i + 1] ?? 1152) - barStart - 4;
          const size = Math.min(9, barWidth / count);
          if (size >= 2) {
            for (let n = 0; n < count; n++) box(barStart + n * size, y - 5, size - 1, 10, chartColors[indices[i]], 1);
          } else box(barStart, y - 5, barWidth, 10, chartColors[indices[i]], 1);
        });
      });
      label(poster ? '1マス＝1曲' : '各週のランクイン曲数', 830, poster ? bottom + 18 : footer - 28, 16, muted);
    }
    line(48, footer, 1152, footer, edge);
    const dateNote = cutoff ? 'Billboard JAPAN：' + chartDates[0] + '〜' + cutoff : '';
    const releaseNoteFooter = '作品日付はSpotify上の情報を基本とし、確認できた国内配信日を優先' + (poster ? '' : 'しています。');
    label(dateNote, 48, footer + 13, 17, muted);
    if (coverage) label(releaseNoteFooter, 48, footer + 41, 16, muted);
    const signatureFont = (poster ? '400 19px' : '400 16px') + ' Meiryo, Arial, sans-serif';
    const lastText = coverage ? releaseNoteFooter : dateNote;
    const lastBottom = footer + (coverage ? 41 : 13) + ctx.measureText(lastText).actualBoundingBoxDescent;
    ctx.font = signatureFont;
    const signatureHeight = ctx.measureText('@zero379198').actualBoundingBoxDescent;
    window.drawImageSignature(ctx, {
      right: 48, bottom: poster && lastText ? canvas.height - lastBottom + signatureHeight : 46,
      font: signatureFont,
      color: poster ? '#101c30' : muted
    });
    return totals;
  }

  async function showPage() {
    const page = pages[Number($('reviewPage').value)];
    if (!page) return;
    const token = ++revision;
    redrawPhoto = undefined;
    photoControls.hidden = true;
    $('reviewStatus').textContent = '画像を作成中…';
    $('reviewSave').disabled = true;
    const poster = layout.value === 'poster';
    const [portrait, covers, yearEndEntries, placements] = await Promise.all([
      image(photos.get(page.group.keys[0])),
      Promise.all(page.releases.map(releaseCover)),
      loadYearEnd().then(data => {
        const records = data[page.year]?.[page.group.name] || {};
        return Promise.all(yearEndCharts.filter(([code]) => records[code]).map(async ([code, name, unit]) => {
          const record = records[code];
          const cover = code === 'artist'
            ? await image(photos.get(page.group.keys[0])) || await image(record.cover)
            : await image(record.cover);
          return {name, unit, record, cover};
        }));
      }),
      poster && page.group.scope === 'boys'
        ? Promise.all(chartCodes.map(code => loadChart('korean', code))).then(dashboards =>
          dashboards.map((chart, i) => boysPlacement(page.dashboards[i], chart, page.group, page.year)))
          .catch(error => { console.error('Boy group ranks', error); return []; })
        : []
    ]);
    if (token !== revision) return;
    const totals = draw(page, portrait, covers, yearEndEntries, poster, placements);
    photoControls.hidden = !poster || !portrait;
    if (!photoControls.hidden) {
      loadPhotoSettings(page.group).forEach((value, index) => { photoInputs[index].value = value; });
    }
    canvas.dataset.layout = layout.value;
    $('reviewReleases').hidden = !page.releases.length;
    $('reviewReleaseList').replaceChildren(...page.releases.map(row => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = 'releases.html?' + new URLSearchParams({month: row.date.slice(0, 7), date: row.date, release: row.id});
      link.textContent = row.date.slice(5).replace('-', '/') + ' ' + row.title;
      item.append(link);
      return item;
    }));
    canvas.setAttribute('aria-label', page.group.name + ' ' + page.year + '年の年間まとめ');
    $('reviewAlternative').textContent = [
      ...yearEndEntries.map(({name, unit, record}) =>
        'Year End ' + name + ' ' + record.rank + '位 ' + record.title + (unit ? '（' + record.count + unit + '）' : '')
        + (record.boysRank ? ' ボーイズグループ ' + record.boysRank + '位（K-POPを含む）' : '')),
      ...chartNames.flatMap((name, i) => totals[i] ? [name + ' ' + totals[i] + '回'] : []),
      ...placements.flatMap((rank, i) => rank ? [(chartNames[i] + ' ') + 'ボーイズグループ ' + rank + '位（K-POPを含む）'] : []),
      ...page.releases.map(row => row.date + ' ' + row.title),
      ...page.charts.flatMap((chart, index) => [...chart].filter(([date, count]) =>
        count && date >= page.start && date < page.end).map(([date, count]) =>
        (chartNames[index] + ' ') + date + ' ' + count + '曲'))
    ].join('。');
    $('reviewStatus').textContent = '';
    $('reviewSave').disabled = false;
    $('reviewResult').hidden = false;
  }

  $('reviewSearch').oninput = () => {
    listLimit = 40;
    $('reviewDirectory').open = true;
    renderList();
  };
  $('reviewMore').onclick = () => { listLimit += 40; renderList(); };
  $('reviewYear').onchange = () => { if (selected) selectGroup(selected); };
  $('reviewPage').onchange = showPage;
  photoInputs.forEach(input => {
    input.oninput = () => changePhotoSettings(photoInputs.map(control => control.valueAsNumber));
  });
  $('reviewPhotoReset').onclick = () => {
    photoDefaults.forEach((value, index) => { photoInputs[index].value = value; });
    changePhotoSettings(photoDefaults);
  };
  layout.onchange = () => {
    if (!selected) return;
    updateReviewUrl(selected, $('reviewYear').value);
    showPage();
  };
  $('reviewSave').onclick = () => {
    const page = pages[Number($('reviewPage').value)];
    canvas.toBlob(blob => {
      if (!blob) { $('reviewStatus').textContent = '画像を保存できませんでした。'; return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = (page.group.name + '-' + page.year + (page.label ? '-' + page.label : '') +
        (canvas.dataset.layout === 'poster' ? '-photo-timeline' : '')).replace(/[\\/:*?"<>|]/g, '-') + '.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }, 'image/png');
  };

  $('reviewStatus').textContent = 'グループ一覧を読み込み中…';
  Promise.all([
    json('artists-registry.json'),
    json('release-calendar-data.json?v=20261219-spotify'),
    json('data/annual-review-hot100-2026.json')
  ]).then(([registry, releases, totals]) => {
    calendar = releases;
    const {artists, aliases} = registry.site.boys;
    const units = calendar.artists.filter(row => row.chartScope === 'all' && !artists.includes(row.name));
    const counts = new Map(Object.entries(totals).map(([scope, rows]) =>
      [scope, new Map(rows.map(([name, count]) => [norm(name), count]))]));
    groups = [
      ...artists.map(name => ({name, scope: 'boys', keys: [norm(name), ...(aliases[name] || []).map(norm)]})),
      ...units.map(({name, chartScope}) => ({name, scope: chartScope, keys: [norm(name)]}))
    ].map(group => ({
      ...group,
      hot100Count: group.keys.map(key => counts.get(group.scope)?.get(key)).find(count => count !== undefined) ?? 0
    })).sort((a, b) => b.hot100Count - a.hot100Count || a.name.localeCompare(b.name, 'ja'));
    $('reviewStatus').textContent = '';
    renderList();
    const artist = params.get('artist');
    const group = artist && groups.find(item => item.keys.includes(norm(artist)));
    if (group) {
      $('reviewDirectory').open = false;
      selectGroup(group);
    } else if (artist) {
      $('reviewStatus').textContent = '年間まとめの対象は国内ボーイズグループです。';
    }
  }).catch(error => {
    $('reviewStatus').textContent = 'グループ一覧を読み込めませんでした。ページを開き直してください。';
    console.error(error);
  });
})();
