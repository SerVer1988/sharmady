const SIZE = 12;
const TURN_SECONDS = 10;
const START_ENERGY = 10;

const PIECES = {
  warrior:   { name: 'Воин', short: 'В', move: 1 },
  guardian:  { name: 'Хранитель', short: 'Х', move: 1 },
  devourer:  { name: 'Пожиратель', short: 'П', move: 2 },
  symbiont:  { name: 'Симбионт', short: 'С', move: 1 },
  loner:     { name: 'Одиночка', short: 'О', move: 2 },
  matrix:    { name: 'Матрица', short: 'М', move: 1 }
};

const ARMY = ['warrior','warrior','warrior','guardian','devourer','symbiont','loner','matrix'];

const PLAYER_SETUP = {
  2: [
    { id:'p1', name:'Игрок 1', color:'red',  team:'a', pieces:[...ARMY] },
    { id:'p2', name:'Игрок 2', color:'blue', team:'b', pieces:[...ARMY] }
  ],
  4: [
    // Порядок игроков по часовой стрелке: красный → зелёный → синий → жёлтый.
    // Красный + синий — команда A; зелёный + жёлтый — команда B.
    { id:'p1', name:'Игрок 1', color:'red',    team:'a', pieces:[...ARMY] },
    { id:'p2', name:'Игрок 2', color:'green',  team:'b', pieces:[...ARMY] },
    { id:'p3', name:'Игрок 3', color:'blue',   team:'a', pieces:[...ARMY] },
    { id:'p4', name:'Игрок 4', color:'yellow', team:'b', pieces:[...ARMY] }
  ]
};

// В режиме 1×1 команды расположены по противоположным сторонам.
// В режиме 2×2 у каждой команды диагональные углы:
// A (красный + синий): база в красном углу, флаг в синем.
// B (зелёный + жёлтый): база в зелёном углу, флаг в жёлтом.
const TEAM_META_BY_MODE = {
  2: {
    a: { name:'Команда Красных', base:{r:0,c:SIZE-1}, flag:{r:0,c:0} },
    b: { name:'Команда Синих',  base:{r:SIZE-1,c:0}, flag:{r:SIZE-1,c:SIZE-1} }
  },
  4: {
    a: { name:'Команда Красных + Синих', base:{r:0,c:0}, flag:{r:SIZE-1,c:SIZE-1} },
    b: { name:'Команда Зелёных + Жёлтых', base:{r:0,c:SIZE-1}, flag:{r:SIZE-1,c:0} }
  }
};

function teamMeta(){ return TEAM_META_BY_MODE[state.playerCount] || TEAM_META_BY_MODE[2]; }

// Точная стартовая схема из прототипа: флаг в углу, остальные 8 клеток заняты фигурами.
// М О
// С Х В
// П В В
const ARTIFACT_TYPES = {
  shield: { name:'Щит', icon:'🛡', description:'Блокирует один захват фигуры.' },
  boots: { name:'Сапоги', icon:'👢', description:'Увеличивают дальность движения на 1 клетку.' },
  crystal: { name:'Кристалл', icon:'💎', description:'+5 энергии команде. Одноразовый.' }
};

const ARTIFACT_SPAWNS = [
  { type:'shield', r:4, c:4 },
  { type:'boots', r:4, c:7 },
  { type:'boots', r:7, c:4 },
  { type:'shield', r:7, c:7 },
  { type:'crystal', r:5, c:5 },
  { type:'crystal', r:6, c:6 }
];

const ANCIENT_OBJECTS = [
  { id:'obelisk', type:'obelisk', name:'Обелиск энергии', icon:'🗿', r:5, c:6 },
  { id:'portalA', type:'portal', name:'Портал', icon:'🌀', r:3, c:8, pair:'portalB' },
  { id:'portalB', type:'portal', name:'Портал', icon:'🌀', r:8, c:3, pair:'portalA' }
];

const START_LAYOUT = [
  { type:'matrix',   r:0, c:1 },
  { type:'loner',    r:0, c:2 },
  { type:'symbiont', r:1, c:0 },
  { type:'guardian', r:1, c:1 },
  { type:'warrior',  r:1, c:2 },
  { type:'devourer', r:2, c:0 },
  { type:'warrior',  r:2, c:1 },
  { type:'warrior',  r:2, c:2 }
];

// Зоны старта в режиме 2×2 — отдельные, не пересекаются:
// красный: верхний левый; зелёный: верхний правый;
// синий: нижний правый; жёлтый: нижний левый.
const START_ZONES = {
  red: START_LAYOUT,
  green: START_LAYOUT.map(({type,r,c})=>({type,r,c:SIZE-1-c})),
  blue: START_LAYOUT.map(({type,r,c})=>({type,r:SIZE-1-r,c:SIZE-1-c})),
  yellow: START_LAYOUT.map(({type,r,c})=>({type,r:SIZE-1-r,c}))
};

const CORNER_NAMES = {
  '0:0':'верхний левый',
  [`0:${SIZE-1}`]:'верхний правый',
  [`${SIZE-1}:${SIZE-1}`]:'нижний правый',
  [`${SIZE-1}:0`]:'нижний левый'
};

const state = {
  players: [],
  teams: {},
  pieces: [],
  board: [],
  flags: {},
  currentPlayerIndex: -1,
  selectedPieceId: null,
  legalMoves: [],
  timer: TURN_SECONDS,
  timerInterval: null,
  lastMove: null,
  winner: null,
  gameOver: false,
  log: [],
  artifacts: [],
  ancientObjects: [],
  playerCount: 2
};

const els = {
  setup: document.getElementById('setup'),
  game: document.getElementById('game'),
  board: document.getElementById('board'),
  teamPanel: document.getElementById('teamPanel'),
  turnLabel: document.getElementById('turnLabel'),
  timerValue: document.getElementById('timerValue'),
  timerBar: document.getElementById('timerBar'),
  selectedInfo: document.getElementById('selectedInfo'),
  actionButtons: document.getElementById('actionButtons'),
  log: document.getElementById('log'),
  restartBtn: document.getElementById('restartBtn'),
  gameOver: document.getElementById('gameOver'),
  winnerTitle: document.getElementById('winnerTitle'),
  winnerText: document.getElementById('winnerText'),
  playAgainBtn: document.getElementById('playAgainBtn')
};

document.querySelectorAll('#setup .mode-btn').forEach(btn => btn.addEventListener('click', () => startGame(Number(btn.dataset.players))));
els.restartBtn.addEventListener('click', () => restartSameMode());
els.playAgainBtn.addEventListener('click', () => restartSameMode());

function startGame(playerCount) {
  clearInterval(state.timerInterval);
  state.playerCount = playerCount;
  state.players = PLAYER_SETUP[playerCount].map(p => ({...p, pieces:[...p.pieces]}));
  const meta = TEAM_META_BY_MODE[playerCount];
  state.teams = {
    a: { id:'a', name:meta.a.name, energy:START_ENERGY, score:0, flagHome:true },
    b: { id:'b', name:meta.b.name, energy:START_ENERGY, score:0, flagHome:true }
  };
  state.pieces = [];
  state.board = Array.from({length:SIZE},()=>Array(SIZE).fill(null));
  state.flags = {
    a: { r: meta.a.flag.r, c: meta.a.flag.c, home:true, carrier:null },
    b: { r: meta.b.flag.r, c: meta.b.flag.c, home:true, carrier:null }
  };
  state.currentPlayerIndex = -1;
  state.selectedPieceId = null;
  state.legalMoves = [];
  state.lastMove = null;
  state.winner = null;
  state.gameOver = false;
  state.log = [];
  state.artifacts = ARTIFACT_SPAWNS.map((a,i)=>({ ...a, id:`artifact-${i+1}`, picked:false }));
  state.ancientObjects = ANCIENT_OBJECTS.map(o=>({ ...o }));

  createPieces(playerCount);
  state.log = [];
  els.setup.classList.add('hidden');
  els.game.classList.remove('hidden');
  els.gameOver.classList.add('hidden');
  addLog(`<b>Игра началась.</b> ${playerCount===4?'Режим 2×2: красные + синие против зелёных + жёлтых. На поле 4 отдельные армии — по 8 фигур в каждом углу.':'Режим 1×1: красная и синяя армии.'} У каждой команды ${START_ENERGY} энергии.`);
  if(playerCount===4){
    addLog('Красные — верхний левый угол (база команды А); зелёные — верхний правый (база команды Б); синие — нижний правый (флаг команды А); жёлтые — нижний левый (флаг команды Б).');
  }
  addLog('Первый ход делает тот, кто первым переместит свою фигуру. Выбор фигуры не фиксирует очередь.');
  renderAll();
  updateTimer();
}

function restartSameMode(){
  const count = state.players.length || 2;
  startGame(count);
}

function createPieces(playerCount){
  for(const player of state.players){
    // В 1×1 используются только красная и синяя зоны.
    // В 2×2 каждому цвету назначена собственная зона в своём углу.
    const layout = START_ZONES[player.color] || START_LAYOUT;

    layout.forEach((entry,i)=>{
      const piece={
        id:`${player.id}-${i+1}`,
        owner:player.id,
        team:player.team,
        color:player.color,
        type:entry.type,
        r:entry.r,
        c:entry.c,
        alive:true,
        carrier:null,
        shielded:false,
        artifact:null
      };
      state.pieces.push(piece);
      state.board[piece.r][piece.c]=piece.id;
    });
  }
}

function currentPlayer(){ return state.players[state.currentPlayerIndex] || null; }
function teamOfPlayer(player){ return player.team; }
function getPiece(id){ return state.pieces.find(p=>p.id===id) || null; }
function getPlayer(id){ return state.players.find(p=>p.id===id) || null; }
function getTeam(team){ return state.teams[team]; }
function inBounds(r,c){ return r>=0 && r<SIZE && c>=0 && c<SIZE; }
function posKey(r,c){ return `${r}:${c}`; }
function samePos(a,b){ return a.r===b.r && a.c===b.c; }
function distanceTo(a,b){ return Math.max(Math.abs(a.r-b.r), Math.abs(a.c-b.c)); }
function manhattan(a,b){ return Math.abs(a.r-b.r)+Math.abs(a.c-b.c); }

function applyTurnStartEffects(player){
  if(!player) return;
  const team = getTeam(player.team);

  const guardians = state.pieces.filter(p => p.alive && p.owner===player.id && p.type==='guardian').length;
  if(guardians){
    team.energy += guardians;
    addLog(`<b>${player.name}</b>: Хранители принесли +${guardians} энергии.`);
  }

  if(state.ancientObjects.some(o=>o.type==='obelisk' && state.board[o.r]?.[o.c])){
    const occupant = getPiece(state.board[5][6]);
    if(occupant?.alive && occupant.team===player.team){
      team.energy += 2;
      addLog(`<b>${player.name}</b>: Обелиск энергии дал +2 энергии.`);
    }
  }

  state.pieces.filter(p=>p.alive).forEach(p=>{ if(p.shielded) p.shielded = false; });
}

function startTurn(){
  if(state.gameOver) return;
  state.selectedPieceId = null;
  state.legalMoves = [];
  state.timer = TURN_SECONDS;
  applyTurnStartEffects(currentPlayer());
  updateTurnLabel();
  renderAll();
  runTimer();
}

function runTimer(){
  clearInterval(state.timerInterval);
  updateTimer();
  state.timerInterval = setInterval(()=>{
    state.timer -= 1;
    updateTimer();
    if(state.timer <= 0){
      clearInterval(state.timerInterval);
      timeoutTurn();
    }
  },1000);
}

function updateTimer(){
  if(state.currentPlayerIndex < 0){
    els.timerValue.textContent = '—';
    els.timerBar.style.width = '0%';
    els.timerBar.style.background = '#64748b';
    return;
  }
  els.timerValue.textContent = state.timer;
  const pct = Math.max(0, state.timer / TURN_SECONDS * 100);
  els.timerBar.style.width = `${pct}%`;
  els.timerBar.style.background = state.timer <= 3 ? '#ef4444' : state.timer <= 6 ? '#f59e0b' : '#22c55e';
}

function timeoutTurn(){
  const player = currentPlayer();
  const team = getTeam(player.team);
  if(team.energy > 0) team.energy -= 1;
  addLog(`<b>${player.name}</b> не успел сделать ход. -1 энергии и передача хода.`);
  nextTurn();
}

function nextTurn(){
  if(state.gameOver) return;
  state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
  startTurn();
}

function updateTurnLabel(){
  const p = currentPlayer();
  if(!p){
    els.turnLabel.textContent = state.playerCount===4 ? 'Первый ход — переместите фигуру любого цвета' : 'Первый ход — переместите любую фигуру';
    return;
  }
  const team = getTeam(p.team);
  els.turnLabel.textContent = `${p.name} · ${team.name} · энергия команды: ${team.energy}`;
}

function renderAll(){
  renderTeams();
  renderBoard();
  renderSelected();
  renderLog();
  updateTurnLabel();
}

function renderTeams(){
  const meta=teamMeta();
  const html = ['a','b'].map(teamId=>{
    const team=getTeam(teamId);
    const players=state.players.filter(p=>p.team===teamId)
      .map(p=>`${p.name} (${colorName(p.color)} · 8 фигур)`).join(' + ');
    const active=currentPlayer()?.team===teamId?'active':'';
    const base=meta[teamId].base;
    const flag=state.flags[teamId];
    const baseName=CORNER_NAMES[posKey(base.r,base.c)] || 'поле';
    const flagName=CORNER_NAMES[posKey(flag.r,flag.c)] || 'поле';
    return `<div class="team-card team-${teamId} ${active}">
      <div class="team-main"><span class="swatch"></span><div><div class="team-name">${team.name}</div><div class="players-line">${players}</div><div class="players-line">База: ${baseName} · Флаг: ${flagName}</div></div></div>
      <div class="energy">${team.energy}<small> энергия</small></div>
    </div>`;
  }).join('');
  els.teamPanel.innerHTML=html;
}

function colorName(color){
  return ({red:'красные',green:'зелёные',blue:'синие',yellow:'жёлтые'})[color] || color;
}

function renderBoard(){
  const cells=[];
  const meta=teamMeta();
  for(let r=0;r<SIZE;r++){
    for(let c=0;c<SIZE;c++){
      const cellClasses=['cell'];
      let label='';
      if(r===meta.a.base.r && c===meta.a.base.c){ cellClasses.push('base-a'); label += '<span class="base-symbol" title="База команды А">🏰</span>'; }
      if(r===meta.b.base.r && c===meta.b.base.c){ cellClasses.push('base-b'); label += '<span class="base-symbol" title="База команды Б">🏰</span>'; }
      for(const teamId of ['a','b']){
        const flag=state.flags[teamId];
        if(!flag.carrier && r===flag.r && c===flag.c){ cellClasses.push(`flag-${teamId}`); label += `<span class="flag-symbol" title="Флаг ${getTeam(teamId).name}">🚩</span>`; }
      }
      if(state.legalMoves.some(m=>m.r===r && m.c===c)) cellClasses.push('legal');
      if(state.lastMove && ((state.lastMove.from.r===r&&state.lastMove.from.c===c)||(state.lastMove.to.r===r&&state.lastMove.to.c===c))) cellClasses.push('last-move');
      const artifact = state.artifacts.find(a=>!a.picked && a.r===r && a.c===c);
      const ancient = state.ancientObjects.find(o=>o.r===r && o.c===c);
      if(artifact) { cellClasses.push('artifact-cell'); label += '<span class="artifact-dot" title="Неизвестная находка" aria-label="Неизвестная находка"></span>'; }
      if(ancient) { cellClasses.push('ancient-cell'); label += `<span class="ancient-symbol" title="${ancient.name}">${ancient.icon}</span>`; }
      const pieceId = state.board[r][c];
      const piece = pieceId ? getPiece(pieceId) : null;
      let inner = label;
      if(piece){
        const selected = piece.id===state.selectedPieceId ? 'current' : '';
        const shielded = piece.shielded ? 'shielded' : '';
        const carrier = piece.carrier ? 'carrier' : '';
        const hasArtifact = piece.artifact ? 'has-artifact' : '';
        const boots = piece.artifact==='boots' ? 'has-boots' : '';
        inner += `<div class="piece ${piece.color} ${selected} ${shielded} ${carrier} ${hasArtifact} ${boots}" title="${pieceTooltip(piece)}">${PIECES[piece.type].short}</div>`;
      }
      cells.push(`<div class="${cellClasses.join(' ')}" data-r="${r}" data-c="${c}">${inner}</div>`);
    }
  }
  els.board.innerHTML = cells.join('');
  els.board.querySelectorAll('.cell').forEach(cell=>cell.addEventListener('click',()=>onCellClick(Number(cell.dataset.r),Number(cell.dataset.c))));
}

function pieceTooltip(piece){
  const owner=getPlayer(piece.owner)?.name || '';
  const flag=piece.carrier ? ' · несёт флаг' : '';
  const artifact=piece.artifact ? ` · ${ARTIFACT_TYPES[piece.artifact].name}` : '';
  return `${PIECES[piece.type].name} · ${owner}${flag}${artifact}`;
}

function renderSelected(){
  const piece = getPiece(state.selectedPieceId);
  if(!piece){
    els.selectedInfo.innerHTML='Выберите свою фигуру.';
    els.actionButtons.innerHTML='';
    return;
  }
  const owner=getPlayer(piece.owner);
  const team=getTeam(piece.team);
  let text=`<strong>${PIECES[piece.type].name}</strong><br>${owner.name} · ${team.name}`;
  if(piece.carrier) text += '<br>⚑ Несёт флаг';
  if(piece.shielded) text += '<br>🛡 Щит активен';
  if(piece.artifact) text += `<br>${ARTIFACT_TYPES[piece.artifact].icon} ${ARTIFACT_TYPES[piece.artifact].name}`;
  els.selectedInfo.innerHTML=text;
  const buttons=[];

  if(piece.type==='symbiont'){
    buttons.push(`<button class="action-btn" data-action="shield" ${canShield(piece)?'':'disabled'}>🛡 Защитить соседнего союзника — 2 энергии</button>`);
  }
  if(piece.type==='matrix'){
    const opts=['guardian','devourer','symbiont','loner'].map(type=>`<button class="action-btn" data-transform="${type}" ${canTransform(piece,type)?'':'disabled'}>✦ Превратить Воина → ${PIECES[type].name} — 5 энергии</button>`).join('');
    buttons.push(opts);
  }
  if(buttons.length===0) buttons.push('<div class="players-line">Для этой фигуры сейчас нет отдельной способности.</div>');
  els.actionButtons.innerHTML=buttons.join('');
  els.actionButtons.querySelectorAll('[data-action="shield"]').forEach(btn=>btn.addEventListener('click',()=>shieldAction(piece.id)));
  els.actionButtons.querySelectorAll('[data-transform]').forEach(btn=>btn.addEventListener('click',()=>transformAction(piece.id,btn.dataset.transform)));
}

function renderLog(){ els.log.innerHTML = state.log.map(x=>`<div class="log-line">${x}</div>`).join(''); els.log.scrollTop=els.log.scrollHeight; }
function addLog(text){ state.log.unshift(text); if(state.log.length>80) state.log.length=80; renderLog(); }

function onCellClick(r,c){
  if(state.gameOver) return;
  const clickedId = state.board[r][c];
  const clickedPiece = clickedId ? getPiece(clickedId) : null;

  if(state.selectedPieceId){
    const legal = state.legalMoves.find(m=>m.r===r && m.c===c);
    if(legal){ performMove(state.selectedPieceId,r,c); return; }
  }

  if(clickedPiece && clickedPiece.alive && (state.currentPlayerIndex < 0 || clickedPiece.owner===currentPlayer()?.id)){
    selectPiece(clickedPiece.id);
  } else {
    state.selectedPieceId=null;
    state.legalMoves=[];
    renderAll();
  }
}

function selectPiece(id){
  const piece=getPiece(id);
  if(!piece || !piece.alive) return;

  // До первого перемещения выбирать можно любую фигуру.
  // Очерёдность фиксируется только после фактического хода.
  if(state.currentPlayerIndex >= 0 && piece.owner!==currentPlayer()?.id) return;
  state.selectedPieceId=id;
  state.legalMoves=getLegalMoves(piece);
  renderAll();
}

function getLegalMoves(piece){
  const bonus = piece.artifact==='boots' && !piece.carrier ? 1 : 0;
  if(piece.carrier) return getMovesWithRange(piece,1);
  switch(piece.type){
    case 'warrior':
    case 'guardian':
    case 'symbiont':
    case 'matrix': return getMovesWithRange(piece,1+bonus);
    case 'devourer': return getMovesWithRange(piece,2+bonus,'orthogonal');
    case 'loner': {
      const allied = adjacentPieces(piece).some(p=>p.team===piece.team && p.alive);
      return getMovesWithRange(piece,(allied?2:3)+bonus,'any',true);
    }
    default: return [];
  }
}

function getMovesWithRange(piece, maxRange, mode='any', allowAttack=true){
  const result=[];
  for(let dr=-maxRange;dr<=maxRange;dr++){
    for(let dc=-maxRange;dc<=maxRange;dc++){
      if(dr===0&&dc===0) continue;
      const absDr=Math.abs(dr), absDc=Math.abs(dc);
      const dist = mode==='orthogonal' ? absDr+absDc : Math.max(absDr,absDc);
      if(dist<1 || dist>maxRange) continue;
      if(mode==='orthogonal' && dr!==0 && dc!==0) continue;
      if(mode!=='orthogonal' && absDr!==0 && absDc!==0 && absDr!==absDc) continue;
      // Do not jump over pieces.
      if(!pathClear(piece.r,piece.c,dr,dc,mode)) continue;
      const r=piece.r+dr,c=piece.c+dc;
      if(!inBounds(r,c)) continue;
      const targetId=state.board[r][c];
      const target=targetId?getPiece(targetId):null;
      if(target && target.alive){
        if(target.team===piece.team) continue;
        if(piece.type==='matrix') continue;
        if(piece.carrier) continue;
        result.push({r,c,type:'capture',targetId:target.id});
      } else {
        result.push({r,c,type:'move'});
      }
    }
  }
  return result;
}

function pathClear(r,c,dr,dc,mode){
  const steps=Math.max(Math.abs(dr),Math.abs(dc));
  if(steps<=1) return true;
  const sr=Math.sign(dr), sc=Math.sign(dc);
  // In orthogonal mode we already enforce one axis.
  for(let i=1;i<steps;i++){
    const rr=r+sr*i, cc=c+sc*i;
    if(!inBounds(rr,cc)) return false;
    if(state.board[rr][cc]) return false;
  }
  return true;
}

function artifactTooltip(artifact){
  const data=ARTIFACT_TYPES[artifact.type];
  return `${data.name} — ${data.description}`;
}

function collectArtifactAt(piece){
  const artifact=state.artifacts.find(a=>!a.picked && a.r===piece.r && a.c===piece.c);
  if(!artifact || piece.artifact) return;
  const data=ARTIFACT_TYPES[artifact.type];
  artifact.picked=true;
  if(artifact.type==='crystal'){
    getTeam(piece.team).energy += 5;
    addLog(`<b>${getPlayer(piece.owner).name}</b>: ${data.name} дал +5 энергии.`);
    return;
  }
  piece.artifact=artifact.type;
  addLog(`<b>${getPlayer(piece.owner).name}</b>: ${PIECES[piece.type].name} подобрал ${data.name}.`);
}

function dropArtifactFromPiece(piece){
  if(!piece.artifact) return;
  const existing=state.artifacts.find(a=>a.picked && a.type===piece.artifact);
  if(existing){
    existing.picked=false;
    existing.r=piece.r;
    existing.c=piece.c;
  } else {
    state.artifacts.push({id:`artifact-drop-${Date.now()}`,type:piece.artifact,r:piece.r,c:piece.c,picked:false});
  }
  addLog(`${ARTIFACT_TYPES[piece.artifact].icon} ${ARTIFACT_TYPES[piece.artifact].name} выпал на клетку ${piece.r+1}:${piece.c+1}.`);
  piece.artifact=null;
}

function activateAncientObject(piece){
  const object=state.ancientObjects.find(o=>o.r===piece.r && o.c===piece.c);
  if(!object || piece.carrier) return false;
  if(object.type==='portal'){
    const pair=state.ancientObjects.find(o=>o.id===object.pair);
    if(!pair) return false;
    if(state.board[pair.r][pair.c]){
      addLog(`🌀 Портал заблокирован: выход занят.`);
      return false;
    }
    state.board[piece.r][piece.c]=null;
    piece.r=pair.r; piece.c=pair.c;
    state.board[piece.r][piece.c]=piece.id;
    addLog(`<b>${getPlayer(piece.owner).name}</b>: ${PIECES[piece.type].name} прошёл через портал.`);
    collectArtifactAt(piece);
    return true;
  }
  return false;
}

function performMove(pieceId,r,c){
  const piece=getPiece(pieceId);
  if(!piece || !piece.alive) return;
  const openingMove = state.currentPlayerIndex < 0;
  if(!openingMove && piece.owner!==currentPlayer()?.id) return;
  const legal=state.legalMoves.find(m=>m.r===r&&m.c===c);
  if(!legal) return;

  // Первый ход определяется не выбором фигуры, а её реальным перемещением.
  if(openingMove){
    const firstIndex=state.players.findIndex(player=>player.id===piece.owner);
    if(firstIndex < 0) return;
    state.currentPlayerIndex=firstIndex;
    const firstPlayer=state.players[firstIndex];
    addLog(`<b>${firstPlayer.name}</b> сделал первый ход и начинает игру.`);
    addLog(state.players.length===2
      ? 'Дальше игроки ходят по очереди.'
      : 'Дальше игроки ходят по часовой стрелке.');
    applyTurnStartEffects(firstPlayer);
  }

  const from={r:piece.r,c:piece.c};
  const targetId=state.board[r][c];
  const target=targetId?getPiece(targetId):null;

  if(target && target.team!==piece.team){
    const captured = capturePiece(piece,target);
    if(!captured) return;
    if(state.gameOver) return;
  }

  state.board[piece.r][piece.c]=null;
  piece.r=r; piece.c=c;
  state.board[r][c]=piece.id;

  const team=piece.team;
  // Pick up an enemy flag that is lying on the board.
  const enemyTeam=team==='a'?'b':'a';
  const enemyFlag=state.flags[enemyTeam];
  if(!piece.carrier && !enemyFlag.carrier && r===enemyFlag.r && c===enemyFlag.c){
    piece.carrier=`flag-${enemyTeam}`;
    enemyFlag.carrier=piece.id;
    enemyFlag.home=false;
    getTeam(enemyTeam).flagHome=false;
    addLog(`<b>${getPlayer(piece.owner).name}</b>: ${PIECES[piece.type].name} захватил флаг ${getTeam(enemyTeam).name}!`);
  }

  collectArtifactAt(piece);
  activateAncientObject(piece);
  state.lastMove={from,to:{r:piece.r,c:piece.c}};
  state.selectedPieceId=null;
  state.legalMoves=[];

    // Return own flag if a friendly piece reaches its actual position.
  const ownFlag=state.flags[team];
  if(!ownFlag.carrier && !ownFlag.home && r===ownFlag.r && c===ownFlag.c){
    ownFlag.home=true;
    getTeam(team).flagHome=true;
    addLog(`<b>${getPlayer(piece.owner).name}</b> вернул свой флаг на исходную позицию.`);
  }

  // Score by bringing enemy flag to own base.
  const ownBase=teamMeta()[team].base;
  if(piece.carrier===`flag-${enemyTeam}` && r===ownBase.r && c===ownBase.c){
    if(state.flags[team].home){
      winGame(team,piece);
      return;
    } else {
      addLog(`Нельзя завершить захват: собственный флаг команды ${getTeam(team).name} не на своей позиции.`);
    }
  }

  if(piece.type==='devourer') devourerEffect(piece);
  addLog(`<b>${getPlayer(piece.owner).name}</b>: ${PIECES[piece.type].name} переместился на ${r+1}:${c+1}.`);
  nextTurn();
}

function capturePiece(attacker,target){
  if(target.shielded){
    target.shielded=false;
    addLog(`<b>${getPlayer(attacker.owner).name}</b>: удар по ${PIECES[target.type].name} заблокирован щитом.`);
    return false;
  }
  if(target.artifact==='shield'){
    target.artifact=null;
    addLog(`<b>${getPlayer(attacker.owner).name}</b>: Щит ${PIECES[target.type].name} заблокировал захват и разрушился.`);
    return false;
  }
  // Если на фигуре был артефакт — он падает на клетку.
  if(target.artifact) dropArtifactFromPiece(target);
  // If target carries a flag, it drops on the target's current cell.
  if(target.carrier){
    const flagTeam=target.carrier.replace('flag-','');
    const flag=state.flags[flagTeam];
    flag.carrier=null;
    flag.home=false;
    flag.r=target.r;
    flag.c=target.c;
    getTeam(flagTeam).flagHome=false;
    addLog(`Флаг ${getTeam(flagTeam).name} упал на клетку ${target.r+1}:${target.c+1}.`);
  }
  state.board[target.r][target.c]=null;
  target.alive=false;
  target.carrier=null;
  addLog(`<b>${getPlayer(attacker.owner).name}</b> уничтожил ${PIECES[target.type].name} (${getPlayer(target.owner).name}).`);
  return true;
}

function adjacentPieces(piece){
  const list=[];
  for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++){
    if(dr===0&&dc===0) continue;
    const r=piece.r+dr,c=piece.c+dc;
    if(!inBounds(r,c)) continue;
    const id=state.board[r][c];
    if(id){ const p=getPiece(id); if(p?.alive) list.push(p); }
  }
  return list;
}

function devourerEffect(piece){
  const enemy=adjacentPieces(piece).find(p=>p.team!==piece.team);
  if(!enemy) return;
  const mine=getTeam(piece.team), theirs=getTeam(enemy.team);
  if(theirs.energy<=0) return;
  theirs.energy-=1;
  mine.energy+=1;
  addLog(`<b>${PIECES.devourer.name}</b> украл 1 энергию у ${getTeam(enemy.team).name}.`);
}

function canShield(piece){
  return piece.type==='symbiont' && getTeam(piece.team).energy>=2 && adjacentPieces(piece).some(p=>p.team===piece.team && p.alive && !p.shielded);
}

function shieldAction(pieceId){
  const piece=getPiece(pieceId);
  if(!piece || piece.owner!==currentPlayer().id || piece.type!=='symbiont') return;
  const target=adjacentPieces(piece).find(p=>p.team===piece.team && p.alive && !p.shielded);
  if(!target) return;
  const team=getTeam(piece.team);
  if(team.energy<2) return;
  team.energy-=2;
  target.shielded=true;
  addLog(`<b>${getPlayer(piece.owner).name}</b>: Симбионт поставил щит на ${PIECES[target.type].name}. -2 энергии.`);
  renderAll();
}

function canTransform(matrix,type){
  return matrix.type==='matrix' && getTeam(matrix.team).energy>=5 && adjacentPieces(matrix).some(p=>p.team===matrix.team && p.alive && p.type==='warrior') && ['guardian','devourer','symbiont','loner'].includes(type);
}

function transformAction(matrixId,type){
  const matrix=getPiece(matrixId);
  if(!matrix || matrix.owner!==currentPlayer().id || matrix.type!=='matrix' || !canTransform(matrix,type)) return;
  const target=adjacentPieces(matrix).find(p=>p.team===matrix.team && p.alive && p.type==='warrior');
  if(!target) return;
  getTeam(matrix.team).energy-=5;
  target.type=type;
  addLog(`<b>${getPlayer(matrix.owner).name}</b>: Матрица превратила Воина в ${PIECES[type].name}. -5 энергии.`);
  state.selectedPieceId=matrix.id;
  renderAll();
}

function winGame(team,piece){
  clearInterval(state.timerInterval);
  state.gameOver=true;
  state.winner=team;
  const teamName=getTeam(team).name;
  const player=getPlayer(piece.owner);
  els.winnerTitle.textContent=teamName;
  els.winnerText.textContent=`${player.name} принёс флаг противника на свою базу. Победа по захвату флага.`;
  els.gameOver.classList.remove('hidden');
  addLog(`<b>ПОБЕДА:</b> ${teamName}. Флаг доставлен на базу.`);
  renderAll();
}

// Initial UI state.
els.setup.classList.remove('hidden');
els.game.classList.add('hidden');
