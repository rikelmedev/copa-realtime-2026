const API_URL = 'https://copa-realtime-production.up.railway.app';
const WS_URL = window.location.hostname !== 'localhost'
  ? 'https://impartial-gratitude-production-3dfe.up.railway.app'
  : 'http://localhost:3001';

// ─── Flag emoji ───────────────────────────────────────────────────────────────
const NATIONALITY_ISO = {
  'Brazil': 'BR', 'Argentina': 'AR', 'France': 'FR', 'England': 'GB-ENG',
  'Spain': 'ES', 'Germany': 'DE', 'Portugal': 'PT', 'Netherlands': 'NL',
  'Italy': 'IT', 'Belgium': 'BE', 'Uruguay': 'UY', 'Colombia': 'CO',
  'Chile': 'CL', 'Mexico': 'MX', 'Croatia': 'HR', 'Serbia': 'RS',
  'Poland': 'PL', 'Denmark': 'DK', 'Switzerland': 'CH', 'Norway': 'NO',
  'Sweden': 'SE', 'Austria': 'AT', 'Czech Republic': 'CZ', 'Slovakia': 'SK',
  'Hungary': 'HU', 'Romania': 'RO', 'Turkey': 'TR', 'Greece': 'GR',
  'Morocco': 'MA', 'Senegal': 'SN', 'Nigeria': 'NG', 'Ghana': 'GH',
  'Ivory Coast': 'CI', 'Cameroon': 'CM', 'Egypt': 'EG', 'Algeria': 'DZ',
  'Japan': 'JP', 'South Korea': 'KR', 'Australia': 'AU', 'Iran': 'IR',
  'Saudi Arabia': 'SA', 'Qatar': 'QA', 'USA': 'US', 'Canada': 'CA',
  'Ecuador': 'EC', 'Peru': 'PE', 'Paraguay': 'PY', 'Bolivia': 'BO',
  'Venezuela': 'VE', 'Costa Rica': 'CR', 'Panama': 'PA', 'Honduras': 'HN',
  'Russia': 'RU', 'Ukraine': 'UA', 'Scotland': 'GB-SCT', 'Wales': 'GB-WLS',
  'Ireland': 'IE', 'Northern Ireland': 'GB-NIR',
};

function nationalityFlag(nat) {
  if (!nat) return '';
  const iso = NATIONALITY_ISO[nat];
  if (!iso) return '';
  if (iso.includes('-')) return '';
  const flag = iso.toUpperCase().split('').map(c =>
    String.fromCodePoint(0x1F1E6 - 65 + c.charCodeAt(0))
  ).join('');
  return flag;
}

// ─── Competição selecionada ───────────────────────────────────────────────────
let competitions = [];
let currentCompetition = null;

// ─── Empty State ──────────────────────────────────────────────────────────────
function emptyState(icon, msg, sub = '') {
  return `<div class="empty-state">
    <span class="empty-state__icon">${icon}</span>
    <span class="empty-state__msg">${msg}</span>
    ${sub ? `<span class="empty-state__sub">${sub}</span>` : ''}
  </div>`;
}

// ─── Utils ────────────────────────────────────────────────────────────────────
function formatDate(utcDate) {
  const d = new Date(utcDate);
  const raw = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'America/Sao_Paulo' });
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

function formatDateShort(utcDate) {
  const d = new Date(utcDate);
  const raw = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'America/Sao_Paulo' });
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

function formatTime(utcDate) {
  const d = new Date(utcDate);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
}

function isToday(utcDate) {
  const d = new Date(utcDate);
  const now = new Date();
  return d.toLocaleDateString('pt-BR') === now.toLocaleDateString('pt-BR');
}

function relativeDayLabel(utcDate) {
  const tz = 'America/Sao_Paulo';
  const key = (d) => d.toLocaleDateString('en-CA', { timeZone: tz });
  const target = key(new Date(utcDate));
  const now = new Date();
  if (target === key(now)) return 'Hoje';
  if (target === key(new Date(now.getTime() + 86400000))) return 'Amanhã';
  if (target === key(new Date(now.getTime() - 86400000))) return 'Ontem';
  return '';
}

function startsSoonLabel(m) {
  if (m.status !== 'TIMED' && m.status !== 'SCHEDULED') return '';
  const min = Math.ceil((new Date(m.utcDate) - Date.now()) / 60000);
  if (min <= 0 || min > 180) return '';
  if (min < 60) return `Em ${min} min`;
  const rest = min % 60;
  return `Em ${Math.floor(min / 60)}h${rest ? String(rest).padStart(2, '0') : ''}`;
}

function stageLabel(stage) {
  const map = {
    GROUP_STAGE: 'Fase de Grupos', ROUND_OF_16: 'Oitavas de Final',
    QUARTER_FINALS: 'Quartas de Final', SEMI_FINALS: 'Semifinal',
    THIRD_PLACE: 'Disputa de 3º', FINAL: 'Final',
  };
  return map[stage] || (stage ? stage.replace(/_/g, ' ') : '');
}

function statusLabel(status, minute) {
  switch (status) {
    case 'IN_PLAY': return minute ? `${minute}'` : 'AO VIVO';
    case 'PAUSED':  return 'Intervalo';
    case 'FINISHED': return 'Encerrado';
    case 'SCHEDULED': return 'Programado';
    case 'TIMED': return 'Programado';
    default: return status;
  }
}

function crestImg(url, alt) {
  if (!url) return `<span class="crest-placeholder">${(alt || '?').slice(0,3)}</span>`;
  return `<img class="crest" src="${url}" alt="${alt}" loading="lazy" decoding="async" onerror="this.outerHTML='<span class=crest-placeholder>${(alt||'?').slice(0,3)}</span>'" />`;
}

// ─── Fetch ────────────────────────────────────────────────────────────────────
async function fetchAPI(path) {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function apiPath(path) {
  if (!currentCompetition) return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}competition=${currentCompetition.id}`;
}

// ─── Seletor de Competição ───────────────────────────────────────────────────
const COMP_ICONS = {
  2001: '🏆',  // Champions League
  2002: '🇩🇪',  // Bundesliga
  2021: '🦁',  // Premier League
  2013: '🇧🇷', // Brasileirão
  2152: '🌎',  // Libertadores
};

const COMP_COLORS = {
  2001: '#4d9fff',  // Champions League — azul UEFA
  2002: '#ff7a1a',  // Bundesliga — laranja
  2021: '#b44fff',  // Premier League — roxo
  2013: '#22c55e',  // Brasileirão — verde
  2152: '#f5c518',  // Libertadores — ouro
};

function renderCompetitionPicker(liveCountMap = {}) {
  const el = document.getElementById('competitionPicker');
  if (!el || !competitions.length) return;
  el.innerHTML = competitions.map((c) => {
    const color = COMP_COLORS[c.id] || '#3b82f6';
    const icon  = COMP_ICONS[c.id] || '⚽';
    const isActive = currentCompetition?.id === c.id;
    const liveCount = liveCountMap[c.id] || 0;
    return `
      <button
        class="comp-pill ${isActive ? 'comp-pill--active' : ''}"
        style="--comp-color:${color}"
        onclick="selectCompetition(${c.id})"
      ><span class="comp-pill__icon">${icon}</span>${c.short || c.name}${liveCount > 0 ? `<span class="comp-pill__live">${liveCount}</span>` : ''}</button>`;
  }).join('');
  scrollActiveCompIntoView(el);
}

function scrollActiveCompIntoView(picker) {
  requestAnimationFrame(() => {
    const active = picker.querySelector('.comp-pill--active');
    if (!active) return;
    const targetScroll = active.offsetLeft - picker.offsetWidth / 2 + active.offsetWidth / 2;
    picker.scrollTo({ left: Math.max(0, targetScroll), behavior: 'smooth' });
  });
}

function selectCompetition(id) {
  if (currentCompetition?.id === id) return;
  currentCompetition = competitions.find((c) => c.id === id) || competitions[0];
  renderCompetitionPicker();
  const main = document.querySelector('.main-content');
  if (main) {
    main.classList.add('comp-switching');
    setTimeout(() => {
      loadAll().finally(() => {
        main.classList.remove('comp-switching');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }, 180);
  } else {
    loadAll();
  }
}

// ─── Live Matches ─────────────────────────────────────────────────────────────
function updateFavicon(isLive) {
  const icon = isLive ? '🔴' : '⚽';
  const link = document.querySelector("link[rel='icon']");
  if (link) link.href = `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${icon}</text></svg>`;
}

function updatePageTitle(matches) {
  updateFavicon(matches.length > 0);
  if (!matches.length) {
    document.title = 'Futebol ao Vivo';
    return;
  }
  const m = matches[0];
  const h = m.score?.fullTime?.home ?? m.score?.halfTime?.home ?? 0;
  const a = m.score?.fullTime?.away ?? m.score?.halfTime?.away ?? 0;
  const home = m.homeTeam?.tla || m.homeTeam?.shortName || '';
  const away = m.awayTeam?.tla || m.awayTeam?.shortName || '';
  const min  = m.minute ? ` ${m.minute}'` : '';
  const extra = matches.length > 1 ? ` +${matches.length - 1}` : '';
  document.title = `⚽ ${home} ${h}–${a} ${away}${min}${extra} | Futebol ao Vivo`;
}

let _countdownInterval = null;

function renderNextMatchCard(allMatches) {
  const card = document.getElementById('nextMatchCard');
  if (!card) return;
  const upcoming = allMatches
    .filter(m => m.status === 'TIMED' || m.status === 'SCHEDULED')
    .sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate));
  const next = upcoming[0];
  if (!next) { card.style.display = 'none'; return; }

  if (_countdownInterval) clearInterval(_countdownInterval);

  function render() {
    const diff = new Date(next.utcDate) - Date.now();
    if (diff <= 0) { card.style.display = 'none'; clearInterval(_countdownInterval); return; }
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    const pad = n => String(n).padStart(2, '0');
    const timeStr = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    card.style.display = '';
    card.innerHTML = `
      <div class="nmc__label">Próximo jogo em</div>
      <div class="nmc__countdown">${timeStr}</div>
      <div class="nmc__match">
        <span class="nmc__team">${next.homeTeam?.shortName || next.homeTeam?.name || '?'}</span>
        <span class="nmc__vs">×</span>
        <span class="nmc__team">${next.awayTeam?.shortName || next.awayTeam?.name || '?'}</span>
      </div>
      <div class="nmc__time">${formatTime(next.utcDate)}</div>`;
  }

  render();
  _countdownInterval = setInterval(render, 1000);
}

function renderLiveMatches(matches, allMatches = []) {
  const el = document.getElementById('liveMatches');
  const count = document.getElementById('liveCount');

  updatePageTitle(matches);

  if (!matches.length) {
    el.innerHTML = '';
    count.textContent = '';
    document.getElementById('section-live').style.display = '';
    renderNextMatchCard(allMatches);
    return;
  }

  const card = document.getElementById('nextMatchCard');
  if (card) card.style.display = 'none';
  if (_countdownInterval) { clearInterval(_countdownInterval); _countdownInterval = null; }

  document.getElementById('section-live').style.display = '';
  count.textContent = `${matches.length} ao vivo`;

  el.innerHTML = matches.map((m) => {
    const h = m.score?.fullTime?.home ?? m.score?.halfTime?.home ?? 0;
    const a = m.score?.fullTime?.away ?? m.score?.halfTime?.away ?? 0;
    const min = m.minute || '';
    return `
      <div class="match-card match-card--live schedule-item--clickable" data-id="${m.id}" onclick="openMatchModal(${m.id})" tabindex="0" role="button" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openMatchModal(${m.id})}">
        <div class="match-card__header">
          <span class="match-card__status--live"><span class="live-dot"></span> ${statusLabel(m.status, min)}</span>
          <span class="match-card__venue">${m.venue || ''}</span>
        </div>
        <div class="match-card__body">
          <div class="match-card__team">
            ${crestImg(m.homeTeam.crest, m.homeTeam.tla)}
            <span class="match-card__tla">${m.homeTeam.tla}</span>
            <span class="match-card__fullname">${m.homeTeam.shortName || m.homeTeam.name}</span>
          </div>
          <div class="match-card__scorebox">
            <span class="match-card__score" id="sh-${m.id}">${h}</span>
            <span class="match-card__sep">:</span>
            <span class="match-card__score" id="sa-${m.id}">${a}</span>
          </div>
          <div class="match-card__team match-card__team--away">
            ${crestImg(m.awayTeam.crest, m.awayTeam.tla)}
            <span class="match-card__tla">${m.awayTeam.tla}</span>
            <span class="match-card__fullname">${m.awayTeam.shortName || m.awayTeam.name}</span>
          </div>
        </div>
      </div>`;
  }).join('');
}

// ─── Schedule ─────────────────────────────────────────────────────────────────
function renderSchedule(matches, containerId) {
  const el = document.getElementById(containerId);

  if (!matches.length) {
    el.innerHTML = emptyState('🗓️', 'Nenhum jogo encontrado');
    return;
  }

  const grouped = {};
  matches.forEach((m) => {
    const key = formatDate(m.utcDate);
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(m);
  });

  el.innerHTML = Object.entries(grouped).map(([date, games]) => `
    <div class="schedule-group">
      <div class="schedule-group__date">
        <span>${date}${relativeDayLabel(games[0].utcDate) ? ` <em class="schedule-group__rel${relativeDayLabel(games[0].utcDate) === 'Hoje' ? ' schedule-group__rel--today' : ''}">${relativeDayLabel(games[0].utcDate)}</em>` : ''}</span>
        <span class="schedule-group__count">${games.length} jogo${games.length !== 1 ? 's' : ''}</span>
      </div>
      ${games.map((m) => {
        const finished = m.status === 'FINISHED';
        const live = m.status === 'IN_PLAY' || m.status === 'PAUSED';
        const h = m.score?.fullTime?.home ?? m.score?.halfTime?.home;
        const a = m.score?.fullTime?.away ?? m.score?.halfTime?.away;
        const hasScore = h !== null && h !== undefined;
        const statusCls = finished ? 'status--finished' : live ? 'status--live' : 'status--scheduled';
        const stageLabel = m.group ? `Grupo ${m.group.replace('GROUP_', '')}` : (m.stage === 'ROUND_OF_16' ? 'Oitavas' : m.stage === 'QUARTER_FINALS' ? 'Quartas' : m.stage === 'SEMI_FINALS' ? 'Semi' : m.stage === 'FINAL' ? 'Final' : '');
        const groupLabel = stageLabel || (m.matchday ? `Rd ${m.matchday}` : '');
        const winner = m.score?.winner;
        const homeWon = finished && winner === 'HOME_TEAM';
        const awayWon = finished && winner === 'AWAY_TEAM';
        return `
          <div class="schedule-item anim-fade-up ${live ? 'schedule-item--live' : ''} ${finished || live ? 'schedule-item--clickable' : ''} ${isFavMatch(m) ? 'schedule-item--fav' : ''}" ${finished || live ? `onclick="openMatchModal(${m.id})" tabindex="0" role="button" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openMatchModal(${m.id})}"` : ''}>
            <div class="schedule-item__time">${live ? `<span class="live-dot"></span>` : ''}${formatTime(m.utcDate)}${isFavMatch(m) ? `<span class="fav-badge" title="Meu time">⭐</span>` : ''}</div>
            <div class="schedule-item__teams">
              <div class="schedule-item__team ${homeWon ? 'team--winner' : awayWon ? 'team--loser' : ''}">
                ${crestImg(m.homeTeam.crest, m.homeTeam.tla)}
                <span>${m.homeTeam.shortName || m.homeTeam.name}</span>
              </div>
              <div class="schedule-item__score ${hasScore ? 'has-score' : ''}">
                ${hasScore ? `<b>${h}</b><span>:</span><b>${a}</b>` : '<span class="vs">VS</span>'}
              </div>
              <div class="schedule-item__team schedule-item__team--away ${awayWon ? 'team--winner' : homeWon ? 'team--loser' : ''}">
                <span>${m.awayTeam.shortName || m.awayTeam.name}</span>
                ${crestImg(m.awayTeam.crest, m.awayTeam.tla)}
              </div>
            </div>
            <div class="schedule-item__right">
              ${groupLabel ? `<span class="schedule-item__group${!stageLabel && m.matchday ? ' schedule-item__group--rd' : ''}">${groupLabel}</span>` : ''}
              ${startsSoonLabel(m) ? `<span class="schedule-item__soon">${startsSoonLabel(m)}</span>` : `<span class="schedule-item__status ${statusCls}">${statusLabel(m.status, m.minute)}</span>`}
            </div>
          </div>`;
      }).join('')}
    </div>`).join('');
}

function renderForm(form) {
  if (!form) return '<span class="form-dots form-dots--empty">—</span>';
  return `<span class="form-dots">${form.split('').slice(-5).map(r =>
    `<span class="form-dot form-dot--${r === 'W' ? 'w' : r === 'D' ? 'd' : 'l'}" title="${r === 'W' ? 'Vitória' : r === 'D' ? 'Empate' : 'Derrota'}"></span>`
  ).join('')}</span>`;
}

// Faixas de classificação por competição: [posição inicial, posição final, classe, cor, legenda]
const STANDINGS_ZONES = {
  2001: [ // Champions League (fase de liga)
    [1, 8, 'tr--qualified', '#22C55E', 'Oitavas de final'],
    [9, 24, 'tr--maybe', '#C8A432', 'Playoffs'],
    [25, 36, 'tr--eliminated', '#EF4444', 'Eliminado'],
  ],
  2002: [ // Bundesliga
    [1, 4, 'tr--qualified', '#22C55E', 'Champions League'],
    [5, 5, 'tr--maybe', '#C8A432', 'Europa League'],
    [16, 16, 'tr--maybe', '#C8A432', 'Playoff de rebaixamento'],
    [17, 18, 'tr--eliminated', '#EF4444', 'Rebaixamento'],
  ],
  2021: [ // Premier League
    [1, 4, 'tr--qualified', '#22C55E', 'Champions League'],
    [5, 5, 'tr--maybe', '#C8A432', 'Europa League'],
    [18, 20, 'tr--eliminated', '#EF4444', 'Rebaixamento'],
  ],
  2013: [ // Brasileirão
    [1, 4, 'tr--qualified', '#22C55E', 'Libertadores'],
    [5, 6, 'tr--maybe', '#C8A432', 'Pré-Libertadores'],
    [17, 20, 'tr--eliminated', '#EF4444', 'Rebaixamento'],
  ],
  2152: [ // Libertadores (fase de grupos)
    [1, 2, 'tr--qualified', '#22C55E', 'Oitavas de final'],
    [3, 3, 'tr--maybe', '#C8A432', 'Sul-Americana'],
    [4, 4, 'tr--eliminated', '#EF4444', 'Eliminado'],
  ],
};

// ─── Standings ────────────────────────────────────────────────────────────────
function renderStandings(standings) {
  const el = document.getElementById('standings');

  if (!standings.length) {
    el.innerHTML = emptyState('📊', 'Classificação não disponível', 'Os dados serão carregados em breve');
    return;
  }

  el.innerHTML = standings.map((group, i) => {
    const title = group.group
      ? `Grupo ${group.group.split(/[_\s]/).pop()}`
      : ['REGULAR_SEASON', 'LEAGUE_STAGE'].includes(group.stage) ? 'Classificação'
      : stageLabel(group.stage) || 'Classificação';
    return `
      <div class="standings-group anim-fade-up" style="animation-delay:${i * 0.08}s">
        <div class="standings-group__title">${title}</div>
        <table class="standings-table">
          <thead>
            <tr>
              <th>#</th>
              <th class="th-team">Time</th>
              <th data-tip="Jogos">J</th>
              <th data-tip="Vitórias">V</th>
              <th data-tip="Empates">E</th>
              <th data-tip="Derrotas">D</th>
              <th data-tip="Gols Pró">GP</th>
              <th data-tip="Gols Contra">GC</th>
              <th data-tip="Saldo de Gols">SG</th>
              <th data-tip="Pontos">Pts</th>
              <th data-tip="Últimos 5 jogos" class="th-form">Forma</th>
            </tr>
          </thead>
          <tbody>
            ${group.table.map((row) => {
                const zone = (STANDINGS_ZONES[currentCompetition?.id] || []).find(([from, to]) => row.position >= from && row.position <= to);
                const zoneCls = zone ? zone[2] : 'tr--neutral';
                const isFav = favTeam && row.team.tla === favTeam.tla;
                return `
              <tr class="${zoneCls}${isFav ? ' tr--fav' : ''}">
                <td class="td-pos">${row.position}</td>
                <td class="td-team">
                  ${crestImg(row.team.crest, row.team.tla)}
                  <span class="td-tla">${row.team.tla}</span>
                  <span class="td-name">${row.team.shortName || row.team.name}</span>
                </td>
                <td>${row.playedGames}</td>
                <td>${row.won}</td>
                <td>${row.draw}</td>
                <td>${row.lost}</td>
                <td>${row.goalsFor}</td>
                <td>${row.goalsAgainst}</td>
                <td class="${row.goalDifference > 0 ? 'td-pos' : row.goalDifference < 0 ? 'td-neg' : ''}">
                  ${row.goalDifference > 0 ? '+' : ''}${row.goalDifference}
                </td>
                <td class="td-pts">${row.points}</td>
                <td class="td-form">${renderForm(row.form)}</td>
              </tr>`;
              }).join('')}
          </tbody>
        </table>
        <div class="standings-legend">${(STANDINGS_ZONES[currentCompetition?.id] || []).map(([, , , color, label]) =>
          `<div class="standings-legend__item"><div class="standings-legend__dot" style="background:${color}"></div>${label}</div>`
        ).join('')}</div>
      </div>`;
  }).join('');
}

// ─── Scorers ──────────────────────────────────────────────────────────────────
function renderScorers(scorers) {
  const el = document.getElementById('scorers');

  if (!scorers.length) {
    el.innerHTML = emptyState('🥅', 'Artilheiros não disponíveis ainda', 'Os dados aparecem após as primeiras rodadas');
    return;
  }

  const top = scorers[0];
  const topGoals = top?.goals ?? top?.numberOfGoals ?? 0;
  const topFlag = nationalityFlag(top?.player?.nationality) || '';

  el.innerHTML = `
    ${top ? `
    <div class="scorer-hero anim-fade-up">
      <div class="scorer-hero__rank">🥇</div>
      <div class="scorer-hero__info">
        <span class="scorer-hero__name">${top.player.name}</span>
        <span class="scorer-hero__nat">${topFlag} ${top.player.nationality || ''}</span>
      </div>
      <div class="scorer-hero__team">
        ${crestImg(top.team.crest, top.team.tla)}
        <span>${top.team.shortName || top.team.tla}</span>
      </div>
      <div class="scorer-hero__goals">
        <span class="scorer-hero__num">${topGoals}</span>
        <span class="scorer-hero__lbl">gols</span>
      </div>
    </div>` : ''}
    <div class="scorers-table">
      <div class="scorers-head">
        <span>#</span>
        <span class="sh-player">Jogador</span>
        <span class="sh-team">Seleção</span>
        <span title="Gols">⚽</span>
        <span title="Assistências">🅰️</span>
        <span title="Pênaltis">P</span>
      </div>
      ${scorers.map((s, i) => {
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : null;
        const rankContent = medal
          ? `<span class="scorer-rank scorer-rank--medal">${medal}</span>`
          : `<span class="scorer-rank">${i + 1}</span>`;
        return `
        <div class="scorer-row anim-fade-up ${i < 3 ? `scorer-row--top scorer-row--rank-${i + 1}` : ''}">
          ${rankContent}
          <div class="scorer-player">
            <span class="scorer-name">${s.player.name}</span>
            <span class="scorer-nat" title="${s.player.nationality || ''}">${nationalityFlag(s.player.nationality) || s.player.nationality || ''}</span>
          </div>
          <div class="scorer-team">
            ${crestImg(s.team.crest, s.team.tla)}
            <span>${s.team.tla || s.team.name}</span>
          </div>
          <span class="scorer-goals">${s.goals ?? s.numberOfGoals ?? 0}</span>
          <span class="scorer-assists">${s.assists ?? '—'}</span>
          <span class="scorer-pen">${s.penalties ?? '—'}</span>
        </div>`;
      }).join('')}
    </div>`;
}

// ─── Stats Bar ───────────────────────────────────────────────────────────────
function renderStats(allData) {
  const el = document.getElementById('statsBar');
  if (!el || !allData.length) return;

  const finished = allData.filter((m) => m.status === 'FINISHED');
  const played = finished.length;
  const goals = finished.reduce((sum, m) => {
    return sum + (m.score?.fullTime?.home ?? 0) + (m.score?.fullTime?.away ?? 0);
  }, 0);
  const avg = played ? (goals / played).toFixed(1) : '—';
  const teams = new Set();
  allData.forEach((m) => {
    if (m.homeTeam?.name) teams.add(m.homeTeam.name);
    if (m.awayTeam?.name) teams.add(m.awayTeam.name);
  });

  const values = [played, goals, avg, teams.size];
  const signature = `${currentCompetition?.id}:${values.join('|')}`;
  const changed = signature !== lastStatsSignature;
  lastStatsSignature = signature;

  el.innerHTML = `
    <div class="stats-bar__item"><span class="stats-bar__num">${played}</span><span class="stats-bar__lbl">Partidas</span></div>
    <div class="stats-bar__item"><span class="stats-bar__num">${goals}</span><span class="stats-bar__lbl">Gols</span></div>
    <div class="stats-bar__item"><span class="stats-bar__num">${avg}</span><span class="stats-bar__lbl">Média/jogo</span></div>
    <div class="stats-bar__item"><span class="stats-bar__num">${teams.size}</span><span class="stats-bar__lbl">Seleções</span></div>
  `;

  if (changed && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.querySelectorAll('.stats-bar__num').forEach((numEl, i) => animateCount(numEl, values[i]));
  }
}

let lastStatsSignature = '';

function animateCount(el, target, duration = 700) {
  const end = parseFloat(target);
  if (Number.isNaN(end)) return;
  const decimals = String(target).includes('.') ? 1 : 0;
  const start = performance.now();
  function frame(now) {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = (end * eased).toFixed(decimals);
    if (t < 1) requestAnimationFrame(frame);
    else el.textContent = target;
  }
  requestAnimationFrame(frame);
}

// ─── Hero Card ────────────────────────────────────────────────────────────────
let countdownInterval = null;

function renderHero(liveMatches, allMatches) {
  const el = document.getElementById('hero');
  const now = new Date();

  // Priority: live match → next game today → next upcoming game
  let match = liveMatches[0];
  let mode = 'live';

  if (!match) {
    const next = allMatches
      .filter((m) => new Date(m.utcDate) > now && m.homeTeam?.name && m.awayTeam?.name)
      .sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate))[0];
    if (next) { match = next; mode = 'upcoming'; }
  }

  if (!match) { el.innerHTML = ''; return; }

  const h = match.score?.fullTime?.home ?? match.score?.halfTime?.home ?? 0;
  const a = match.score?.fullTime?.away ?? match.score?.halfTime?.away ?? 0;
  const matchDate = new Date(match.utcDate);
  const isLive = mode === 'live';
  const stage = stageLabel(match.stage);

  const heroColor = COMP_COLORS[currentCompetition?.id] || '#3b82f6';

  el.innerHTML = `
    <div class="hero ${isLive ? 'hero--live' : 'hero--upcoming'}" style="--hero-color:${heroColor}">
      ${match.homeTeam?.crest ? `<div class="hero__crest-bleed hero__crest-bleed--home" style="background-image:url('${match.homeTeam.crest}')"></div>` : ''}
      ${match.awayTeam?.crest ? `<div class="hero__crest-bleed hero__crest-bleed--away" style="background-image:url('${match.awayTeam.crest}')"></div>` : ''}
      <div class="hero__banner">
        ${isLive
          ? (match.status === 'PAUSED'
              ? `<span class="hero__halftime">⏸ INTERVALO</span>&nbsp; · ${currentCompetition?.name || ''}`
              : `<span class="live-dot"></span>&nbsp; AO VIVO · ${currentCompetition?.name || ''}`)
          : `${currentCompetition?.name || ''}${stage ? ' · ' + stage : ''}`}
      </div>
      <div class="hero__inner">
        <div class="hero__body">
          <div class="hero__team">
            <img class="hero__crest" src="${match.homeTeam.crest}" alt="${match.homeTeam.tla}" onerror="this.style.display='none'" />
            <span class="hero__tla">${match.homeTeam.tla}</span>
            <span class="hero__name">${match.homeTeam.shortName || match.homeTeam.name}</span>
          </div>

          <div class="hero__center">
            ${isLive ? `
              <div class="hero__score">
                <span class="${h < a ? 'hero__score--behind' : ''}">${h}</span>
                <span class="hero__sep">:</span>
                <span class="${a < h ? 'hero__score--behind' : ''}">${a}</span>
              </div>
              ${match.status === 'PAUSED'
                ? '<div class="hero__minute hero__minute--paused">Intervalo</div>'
                : match.minute ? `<div class="hero__minute">${match.minute}'</div>` : ''}
              ${match.status !== 'PAUSED' && match.minute && parseInt(match.minute, 10) > 0 ? `
              <div class="hero__progress" title="${match.minute}' de 90'">
                <div class="hero__progress-fill" style="width:${Math.min(parseInt(match.minute, 10) / 90 * 100, 100)}%"></div>
                <span class="hero__progress-mark"></span>
              </div>` : ''}
            ` : `
              <div class="hero__vs">VS</div>
              <div class="hero__time">${formatTime(match.utcDate)}</div>
              <div class="hero__countdown" id="heroCountdown"></div>
            `}
          </div>

          <div class="hero__team hero__team--away">
            <img class="hero__crest" src="${match.awayTeam.crest}" alt="${match.awayTeam.tla}" onerror="this.style.display='none'" />
            <span class="hero__tla">${match.awayTeam.tla}</span>
            <span class="hero__name">${match.awayTeam.shortName || match.awayTeam.name}</span>
          </div>
        </div>
      </div>
      ${match.venue ? `<div class="hero__venue">📍 ${match.venue}</div>` : ''}
    </div>`;

  if (!isLive) {
    if (countdownInterval) clearInterval(countdownInterval);
    function tick() {
      const diff = matchDate - new Date();
      if (diff <= 0) { clearInterval(countdownInterval); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      const el = document.getElementById('heroCountdown');
      if (el) el.textContent = `${h}h ${String(m).padStart(2,'0')}m ${String(s).padStart(2,'0')}s`;
    }
    tick();
    countdownInterval = setInterval(tick, 1000);
  }
}

// ─── Favoritar Time ───────────────────────────────────────────────────────────
let favTeam = JSON.parse(localStorage.getItem('copa_fav_team') || 'null');

function isFavMatch(m) {
  if (!favTeam) return false;
  return m.homeTeam?.tla === favTeam.tla || m.awayTeam?.tla === favTeam.tla;
}

function updateFavBtn() {
  const btn = document.getElementById('favBtn');
  if (!btn) return;
  if (favTeam) {
    btn.innerHTML = `${crestImg(favTeam.crest, favTeam.tla)} ${favTeam.tla}`;
    btn.classList.add('has-fav');
  } else {
    btn.innerHTML = '⭐ Meu Time';
    btn.classList.remove('has-fav');
  }
}

function openFavPicker() {
  const picker = document.getElementById('favPicker');
  const list = document.getElementById('favPickerList');
  const teams = [];
  const seen = new Set();
  Object.values(matchCache || {}).forEach((m) => {
    [m.homeTeam, m.awayTeam].forEach((t) => {
      if (t?.tla && !seen.has(t.tla)) {
        seen.add(t.tla);
        teams.push(t);
      }
    });
  });
  teams.sort((a, b) => (a.shortName || a.name || '').localeCompare(b.shortName || b.name || ''));
  list.innerHTML = teams.map((t) => `
    <div class="fav-picker__team ${favTeam?.tla === t.tla ? 'selected' : ''}" onclick="setFavTeam(${JSON.stringify(JSON.stringify(t))})">
      ${crestImg(t.crest, t.tla)}
      <span>${t.shortName || t.name || t.tla}</span>
    </div>`).join('');
  picker.classList.add('show');
}

function closeFavPicker() {
  document.getElementById('favPicker').classList.remove('show');
}

function closeFavPickerOutside(e) {
  if (e.target === document.getElementById('favPicker')) closeFavPicker();
}

function setFavTeam(teamJson) {
  favTeam = teamJson ? JSON.parse(teamJson) : null;
  localStorage.setItem('copa_fav_team', JSON.stringify(favTeam));
  closeFavPicker();
  updateFavBtn();
  loadAll();
}

// ─── Cache (modal + last good data para rate limit) ──────────────────────────
let matchCache = {};
let lastGoodData = { live: [], matches: [], standings: [], scorers: [] };

// ─── Load All Data ────────────────────────────────────────────────────────────
async function loadAll() {
  try {
    const [live, allMatches, standings, scorers] = await Promise.allSettled([
      fetchAPI(apiPath('/api/live')),
      fetchAPI(apiPath('/api/matches')),
      fetchAPI(apiPath('/api/standings')),
      fetchAPI(apiPath('/api/scorers')),
    ]);

    // Use new data if valid, otherwise fall back to last good data
    const liveData     = live.status === 'fulfilled'       && live.value.length        ? live.value       : lastGoodData.live;
    const allData      = allMatches.status === 'fulfilled' && allMatches.value.length  ? allMatches.value : lastGoodData.matches;
    const standingsVal = standings.status === 'fulfilled'  && standings.value.length   ? standings.value  : lastGoodData.standings;
    const scorersVal   = scorers.status === 'fulfilled'    && scorers.value.length     ? scorers.value    : lastGoodData.scorers;

    // Update last good data only when we receive valid responses
    if (live.status === 'fulfilled')       lastGoodData.live      = live.value;
    if (allMatches.status === 'fulfilled' && allMatches.value.length) lastGoodData.matches   = allMatches.value;
    if (standings.status === 'fulfilled'  && standings.value.length)  lastGoodData.standings = standings.value;
    if (scorers.status === 'fulfilled'    && scorers.value.length)     lastGoodData.scorers   = scorers.value;

    // Cache matches for modal use
    allData.forEach((m) => { matchCache[m.id] = m; });
    liveData.forEach((m) => { matchCache[m.id] = m; });

    renderHero(liveData, allData);
    renderStats(allData);
    renderLiveMatches(liveData, allData);

    // Atualiza badge ao vivo em todas as competições em background
    const liveCountMap = { [currentCompetition.id]: liveData.length };
    renderCompetitionPicker(liveCountMap);
    const otherComps = competitions.filter(c => c.id !== currentCompetition?.id);
    Promise.allSettled(otherComps.map(c =>
      fetchAPI(`/api/live?competition=${c.id}`).then(d => ({ id: c.id, count: d.length }))
    )).then(results => {
      results.forEach(r => { if (r.status === 'fulfilled') liveCountMap[r.value.id] = r.value.count; });
      renderCompetitionPicker(liveCountMap);
    });

    const now = new Date();
    const todayGames = allData.filter((m) => isToday(m.utcDate));
    const upcoming = allData
      .filter((m) => new Date(m.utcDate) > now && !isToday(m.utcDate) && m.homeTeam?.name && m.awayTeam?.name)
      .slice(0, 40);
    const recent = allData
      .filter((m) => m.status === 'FINISHED')
      .sort((a, b) => new Date(b.utcDate) - new Date(a.utcDate))
      .slice(0, 20);

    renderSchedule(todayGames, 'todayMatches');
    renderSchedule(upcoming, 'upcomingMatches');
    renderSchedule(recent, 'recentMatches');
    document.getElementById('section-today').style.display = todayGames.length ? '' : 'none';

    renderStandings(standingsVal);
    renderScorers(scorersVal);

    const footer = document.getElementById('lastUpdate');
    if (footer) {
      const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
      footer.textContent = `Atualizado às ${time}`;
    }

  } catch (err) {
    console.error('Erro ao carregar dados:', err);
  }
}

// ─── Match Detail Modal ───────────────────────────────────────────────────────
let modalRefreshInterval = null;

function closeModal(e) {
  if (e.target.id === 'matchModal') dismissModal();
}

const backToTopBtn = document.getElementById('backToTop');
if (backToTopBtn) {
  window.addEventListener('scroll', () => {
    backToTopBtn.classList.toggle('show', window.scrollY > 500);
  }, { passive: true });
  backToTopBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
}

function dismissModal() {
  document.body.classList.remove('modal-open');
  document.getElementById('matchModal').classList.remove('show');
  if (modalRefreshInterval) { clearInterval(modalRefreshInterval); modalRefreshInterval = null; }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelector('.modal__close')?.addEventListener('click', dismissModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') dismissModal();
  });
});

async function openMatchModal(matchId) {
  const modal = document.getElementById('matchModal');
  const content = document.getElementById('modalContent');
  modal.classList.add('show');
  document.body.classList.add('modal-open');

  if (modalRefreshInterval) { clearInterval(modalRefreshInterval); modalRefreshInterval = null; }

  const cached = matchCache[matchId];
  if (!cached) {
    content.innerHTML = '<div class="modal-loading">Carregando detalhes...</div>';
  } else {
    content.innerHTML = buildModalHead(cached) + '<div class="modal-loading md-loading-events">Carregando eventos...</div>';
  }

  try {
    const home = cached?.homeTeam?.name || '';
    const away = cached?.awayTeam?.name || '';
    const date = cached?.utcDate || '';
    const events = await fetchAPI(
      `/api/match-events?home=${encodeURIComponent(home)}&away=${encodeURIComponent(away)}&date=${encodeURIComponent(date)}`
    );
    const m = cached || {};
    const goals = events.goals || [];
    const bookings = events.bookings || [];
    const subs = events.substitutions || [];
    const homeName = (m.homeTeam?.name || '').toLowerCase();
    const awayName = (m.awayTeam?.name || '').toLowerCase();
    const normalize = (s) => s.toLowerCase().replace(/[^a-z]/g, '');
    const isHome = (e) => {
      const t = normalize(e.team?.name || '');
      const hWords = homeName.split(' ').map(normalize).filter(w => w.length > 2);
      const aWords = awayName.split(' ').map(normalize).filter(w => w.length > 2);
      const hScore = hWords.filter(w => t.includes(w)).length;
      const aScore = aWords.filter(w => t.includes(w)).length;
      return hScore >= aScore;
    };

    const homeGoals    = goals.filter(isHome);
    const awayGoals    = goals.filter((g) => !isHome(g));
    const homeBookings = bookings.filter(isHome);
    const awayBookings = bookings.filter((b) => !isHome(b));
    const homeSubs     = subs.filter(isHome);
    const awaySubs     = subs.filter((s) => !isHome(s));
    const homeYellow   = homeBookings.filter((b) => b.card === 'YELLOW_CARD').length;
    const homeRed      = homeBookings.filter((b) => b.card === 'RED_CARD').length;
    const awayYellow   = awayBookings.filter((b) => b.card === 'YELLOW_CARD').length;
    const awayRed      = awayBookings.filter((b) => b.card === 'RED_CARD').length;

    const timelineEvents = [
      ...goals.map(g => ({ minute: g.minute, side: isHome(g) ? 'home' : 'away',
        type: 'goal', label: g.scorer?.name || 'Gol',
        sub: g.type === 'PENALTY' ? 'Pênalti' : g.type === 'OWN_GOAL' ? 'Gol contra' : (g.assist?.name ? `Ass: ${g.assist.name}` : ''),
        icon: g.type === 'OWN_GOAL' ? '⚽' : '⚽' })),
      ...bookings.map(b => ({ minute: b.minute, side: isHome(b) ? 'home' : 'away',
        type: 'card', label: b.player?.name || '—', sub: '',
        icon: b.card === 'RED_CARD' ? '🟥' : '🟨' })),
      ...subs.map(s => ({ minute: s.minute, side: isHome(s) ? 'home' : 'away',
        type: 'sub', label: s.playerIn?.name || '—', sub: `↓ ${s.playerOut?.name || '—'}`,
        icon: '🔄' })),
    ].sort((a, b) => (a.minute || 0) - (b.minute || 0));

    function timelineItem(e) {
      const isAway = e.side === 'away';
      return `<div class="tl-row ${isAway ? 'tl-row--away' : ''}">
        <div class="tl-home">${!isAway ? `<span class="tl-name">${e.label}</span>${e.sub ? `<span class="tl-sub">${e.sub}</span>` : ''}` : ''}</div>
        <div class="tl-min">${e.minute}'<span class="tl-icon">${e.icon}</span></div>
        <div class="tl-away">${isAway ? `<span class="tl-name">${e.label}</span>${e.sub ? `<span class="tl-sub">${e.sub}</span>` : ''}` : ''}</div>
      </div>`;
    }

    content.innerHTML = buildModalHead(m) + `
      ${timelineEvents.length ? `
      <div class="md-section">
        <div class="md-section-title">Linha do Tempo</div>
        <div class="md-timeline">
          <div class="tl-header"><span>${m.homeTeam?.shortName || ''}</span><span></span><span>${m.awayTeam?.shortName || ''}</span></div>
          ${timelineEvents.map(timelineItem).join('')}
        </div>
      </div>` : ''}

    `;
  } catch (err) {
    const base = cached ? buildModalHead(cached) : '';
    content.innerHTML = base + `<div class="md-empty">Não foi possível carregar os eventos</div>`;
  }

  // Auto-refresh every 30s if match is live
  const isLive = cached?.status === 'IN_PLAY' || cached?.status === 'PAUSED';
  if (isLive) {
    modalRefreshInterval = setInterval(() => {
      if (document.getElementById('matchModal').classList.contains('show')) {
        openMatchModal(matchId);
      } else {
        clearInterval(modalRefreshInterval);
        modalRefreshInterval = null;
      }
    }, 30000);
  }
}

function buildModalHead(m) {
  const ftH = m.score?.fullTime?.home ?? 0;
  const ftA = m.score?.fullTime?.away ?? 0;
  const htH = m.score?.halfTime?.home;
  const htA = m.score?.halfTime?.away;
  const stage = stageLabel(m.stage);
  const group = m.group ? ` · Grupo ${m.group.replace('GROUP_', '')}` : '';
  const matchIsLive     = m.status === 'IN_PLAY' || m.status === 'PAUSED';
  const matchIsFinished = m.status === 'FINISHED';
  const winner  = matchIsFinished ? m.score?.winner : null;
  const homeWon = winner === 'HOME_TEAM';
  const awayWon = winner === 'AWAY_TEAM';
  const mainRef = m.referees?.find((r) => r.type === 'REFEREE') || m.referees?.[0];
  const minute  = m.minute ? `${m.minute}'` : '';

  return `
    <div class="md-head">
      ${m.homeTeam?.crest ? `<div class="md-crest-bleed md-crest-bleed--home" style="background-image:url('${m.homeTeam.crest}')"></div>` : ''}
      ${m.awayTeam?.crest ? `<div class="md-crest-bleed md-crest-bleed--away" style="background-image:url('${m.awayTeam.crest}')"></div>` : ''}
      <div class="md-meta">
        ${matchIsLive
          ? `<span class="md-live-badge"><span class="live-dot"></span> AO VIVO${minute ? ` · ${minute}` : ''} · atualiza em 30s</span>`
          : `${formatDate(m.utcDate)}${group} · ${stage}`}
      </div>
      <div class="md-scoreboard">
        <div class="md-team ${homeWon ? 'md-team--winner' : ''}">
          <img class="md-crest" src="${m.homeTeam.crest}" alt="" onerror="this.style.display='none'" />
          <span class="md-tla">${m.homeTeam.tla}</span>
          <span class="md-fullname">${m.homeTeam.shortName || m.homeTeam.name}</span>
        </div>
        <div class="md-center">
          <div class="md-ft">${ftH} : ${ftA}</div>
          ${htH !== null && htH !== undefined ? `<div class="md-ht">Intervalo ${htH} : ${htA}</div>` : ''}
          ${m.score?.duration === 'EXTRA_TIME' ? `<div class="md-ht">Prorrogação</div>` : ''}
          ${m.score?.duration === 'PENALTY_SHOOTOUT' ? `<div class="md-ht">Pênaltis</div>` : ''}
        </div>
        <div class="md-team md-team--away ${awayWon ? 'md-team--winner' : ''}">
          <img class="md-crest" src="${m.awayTeam.crest}" alt="" onerror="this.style.display='none'" />
          <span class="md-tla">${m.awayTeam.tla}</span>
          <span class="md-fullname">${m.awayTeam.shortName || m.awayTeam.name}</span>
        </div>
      </div>
    </div>
    <div class="md-info-grid">
      <div class="md-info-item">
        <span class="md-info-label">Rodada</span>
        <span class="md-info-value">Rodada ${m.matchday}</span>
      </div>
      ${m.venue ? `<div class="md-info-item">
        <span class="md-info-label">Estádio</span>
        <span class="md-info-value">📍 ${m.venue}</span>
      </div>` : ''}
      ${mainRef ? `<div class="md-info-item">
        <span class="md-info-label">Árbitro</span>
        <span class="md-info-value">${mainRef.name}${mainRef.nationality ? ` (${mainRef.nationality})` : ''}</span>
      </div>` : ''}
      ${matchIsFinished ? `<div class="md-info-item">
        <span class="md-info-label">Resultado</span>
        <span class="md-info-value">${winner === 'HOME_TEAM' ? `Vitória ${m.homeTeam.tla}` : winner === 'AWAY_TEAM' ? `Vitória ${m.awayTeam.tla}` : 'Empate'}</span>
      </div>` : ''}
    </div>`;
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
function moveTabIndicator(btn) {
  const indicator = document.querySelector('.tabs-nav__indicator');
  const nav = btn.closest('.tabs-nav');
  if (!indicator || !nav) return;
  const navRect = nav.getBoundingClientRect();
  const btnRect = btn.getBoundingClientRect();
  indicator.style.left = `${btnRect.left - navRect.left + nav.scrollLeft}px`;
  indicator.style.width = `${btnRect.width}px`;
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    moveTabIndicator(btn);
  });
});

// posiciona o indicador na tab ativa inicial
requestAnimationFrame(() => {
  const active = document.querySelector('.tab-btn.active');
  if (active) moveTabIndicator(active);
});

// ─── WebSocket ────────────────────────────────────────────────────────────────
const socket = io(WS_URL);

socket.on('connect', () => {
  document.getElementById('connDot').className = 'connection-status__dot online';
  document.getElementById('connectionLabel').textContent = 'Ao vivo';
});

socket.on('disconnect', () => {
  document.getElementById('connDot').className = 'connection-status__dot offline';
  document.getElementById('connectionLabel').textContent = 'Desconectado';
});

socket.on('atualizacao', (event) => {
  if (event.type === 'GOL') {
    const { team, score, minute } = event.data || {};
    document.getElementById('golOverlayTeam').textContent = team || '';
    document.getElementById('golOverlayScore').textContent =
      score ? `${score.a}  —  ${score.b}` : '';
    document.getElementById('golOverlayMinute').textContent = minute ? `${minute}'` : '';
    const overlay = document.getElementById('golOverlay');
    overlay.classList.remove('show');
    void overlay.offsetWidth;
    overlay.classList.add('show');
    setTimeout(() => overlay.classList.remove('show'), 4000);
    document.querySelectorAll('.match-card__score').forEach((el) => {
      el.classList.remove('score-gol');
      void el.offsetWidth;
      el.classList.add('score-gol');
      setTimeout(() => el.classList.remove('score-gol'), 1200);
    });
    fetchAPI('/api/live').then(d => renderLiveMatches(d, [])).catch(() => {});
  }
  if (event.type === 'MATCH_START') {
    fetchAPI('/api/live').then(d => renderLiveMatches(d, [])).catch(() => {});
  }
  loadAll();
});

// ─── Pull to Refresh ─────────────────────────────────────────────────────────
(function () {
  const THRESHOLD = 75;
  let startY = 0, curY = 0, active = false, refreshing = false;
  const el = document.getElementById('pullIndicator');
  if (!el) return;

  document.addEventListener('touchstart', (e) => {
    if (refreshing) return;
    startY = e.touches[0].clientY;
    curY = startY;
    active = false;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (refreshing) return;
    curY = e.touches[0].clientY;
    if (window.scrollY > 5) return;
    const pull = curY - startY;
    if (pull <= 0) { active = false; return; }
    active = true;
    el.style.transition = 'none';
    el.style.height = Math.min(pull * 0.55, 70) + 'px';
    el.classList.toggle('pull--ready', pull >= THRESHOLD);
  }, { passive: true });

  document.addEventListener('touchend', async () => {
    if (!active || refreshing) return;
    const pull = curY - startY;
    active = false;

    if (pull >= THRESHOLD) {
      refreshing = true;
      el.classList.remove('pull--ready');
      el.classList.add('pull--refreshing');
      el.style.transition = 'height 0.2s ease';
      el.style.height = '60px';
      await loadAll();
      await new Promise((r) => setTimeout(r, 400));
      el.style.height = '0';
      setTimeout(() => { el.classList.remove('pull--refreshing'); refreshing = false; }, 300);
    } else {
      el.style.transition = 'height 0.25s ease';
      el.style.height = '0';
    }
  }, { passive: true });
})();

// ─── Skeletons ────────────────────────────────────────────────────────────────
function renderSkeletons() {
  const sk = (w, h, extra = '') =>
    `<div class="sk" style="width:${w};height:${h}px${extra ? ';' + extra : ''}"></div>`;

  document.getElementById('hero').innerHTML = `
    <div class="sk-hero">
      <div class="sk-hero__banner"></div>
      <div class="sk-hero__body">
        <div class="sk-hero__team">
          ${sk('72px', 72, 'border-radius:50%')}
          ${sk('60px', 28)}
          ${sk('80px', 12)}
        </div>
        <div class="sk-hero__center">
          ${sk('130px', 64, 'border-radius:6px')}
          ${sk('80px', 18)}
        </div>
        <div class="sk-hero__team">
          ${sk('72px', 72, 'border-radius:50%')}
          ${sk('60px', 28)}
          ${sk('80px', 12)}
        </div>
      </div>
      <div class="sk-hero__venue"></div>
    </div>`;

  const skScheduleRows = (n) => `
    <div class="sk-schedule-wrap">
      ${Array.from({ length: n }, () => `
        <div class="sk-schedule-item">
          ${sk('44px', 15)}
          <div class="sk-teams">
            ${sk('100%', 14)} ${sk('100%', 14, 'border-radius:6px')} ${sk('100%', 14)}
          </div>
          ${sk('48px', 12)}
        </div>`).join('')}
    </div>`;

  ['todayMatches', 'upcomingMatches', 'recentMatches'].forEach((id) => {
    document.getElementById(id).innerHTML = skScheduleRows(4);
  });

  const skStandingsGroup = `
    <div class="sk-standings-group">
      <div class="sk-standings-title"></div>
      ${Array.from({ length: 4 }, () => `
        <div class="sk-standings-row">
          ${sk('20px', 14)} ${sk('120px', 14, 'flex:1')}
          ${Array.from({ length: 5 }, () => sk('24px', 14)).join('')}
        </div>`).join('')}
    </div>`;
  document.getElementById('standings').innerHTML = skStandingsGroup.repeat(3);

  document.getElementById('scorers').innerHTML = `
    <div class="scorers-container">
      ${Array.from({ length: 8 }, () => `
        <div class="sk-scorer-row">
          ${sk('20px', 20, 'margin:0 auto')}
          ${sk('100%', 16)}
          ${sk('80px', 14)}
          ${sk('24px', 20, 'margin:0 auto')}
        </div>`).join('')}
    </div>`;
}

// ─── Init ─────────────────────────────────────────────────────────────────────
updateFavBtn();
renderSkeletons();

(async function init() {
  try {
    competitions = await fetchAPI('/api/competitions');
  } catch {
    competitions = [
      { id: 2001, name: 'Champions League', short: 'UCL' },
      { id: 2002, name: 'Bundesliga',       short: 'BL'  },
      { id: 2021, name: 'Premier League',   short: 'PL'  },
      { id: 2013, name: 'Brasileirão',      short: 'BSA' },
      { id: 2152, name: 'Libertadores',     short: 'CLI' },
    ];
  }
  currentCompetition = competitions[0];
  renderCompetitionPicker();
  loadAll();
})();

setInterval(loadAll, 60000);
