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
  shield: { name:'Щит', icon:'🛡', description:'После доставки можно применить к одной своей фигуре или сохранить. Блокирует один захват.' },
  boots: { name:'Сапоги', icon:'👢', description:'После доставки можно надеть на одну свою фигуру или сохранить. Даёт ей +1 к дальности движения до конца игры.' },
  revive: { name:'Эликсир возрождения', icon:'🧪', description:'Возвращает одну потерянную фигуру игрока, который подобрал эликсир. Можно сохранить до подходящего момента.' },
  timeScroll: { name:'Свиток времени', icon:'⌛', description:'После активации даёт игроку +10 секунд на его следующий ход. Можно сохранить.' },
  core: { name:'Древнее ядро', icon:'⚛️', description:'После доставки можно выбрать одну из трёх мощных наград или сохранить ядро до нужного момента.' }
};

// На старте все точки выглядят одинаково. Их содержимое открывается только при посещении.
// Категории сбалансированы по количеству, а содержимое Клада/Тайны/Ловушки определяется случайно.
const HIDDEN_FIND_SPAWNS = [
  { id:'find1', kind:'treasure', r:3, c:3 },
  { id:'find2', kind:'treasure', r:8, c:8 },
  { id:'find3', kind:'mystery', r:3, c:6 },
  { id:'find4', kind:'mystery', r:8, c:5 },
  { id:'find5', kind:'trap', r:5, c:3 },
  { id:'find6', kind:'trap', r:6, c:8 },
  { id:'portalA', kind:'portal', r:3, c:8, pair:'portalB' },
  { id:'portalB', kind:'portal', r:8, c:3, pair:'portalA' },
  { id:'find9', kind:'source', r:5, c:5 },
  { id:'find10', kind:'source', r:6, c:6 },
  { id:'find11', kind:'ancient', r:5, c:8 },
  { id:'find12', kind:'ancient', r:6, c:3 },
  { id:'find13', kind:'core', r:4, c:6 }
];

const ANCIENT_OBJECT_DATA = {
  obelisk: { name:'Обелиск силы', icon:'🗿', description:'Команда, удерживающая клетку, получает +2 энергии за полный раунд.' },
  altar: { name:'Алтарь возрождения', icon:'🏛️', description:'Если союзная фигура удерживает клетку в начале полного раунда, Алтарь автоматически возвращает одну потерянную фигуру команды. Энергия не тратится; повторно — не чаще одного раза за 3 полных раунда.' },
  timeSeal: { name:'Печать времени', icon:'⏳', description:'Если союзная фигура удерживает Печать в начале полного раунда, каждый игрок противника получает на следующем ходу на 3 секунды меньше.' }
};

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
  timerMax: TURN_SECONDS,
  timerInterval: null,
  timerPaused: false,
  lastMove: null,
  winner: null,
  gameOver: false,
  log: [],
  findSpots: [],
  groundItems: [],
  ancientObjects: [],
  eventModal: null,
  firstPlayerIndex: -1,
  roundNumber: 0,
  ownerTurnCount: {},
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
  inventoryPanel: document.getElementById('inventoryPanel'),
  log: document.getElementById('log'),
  restartBtn: document.getElementById('restartBtn'),
  gameOver: document.getElementById('gameOver'),
  winnerTitle: document.getElementById('winnerTitle'),
  winnerText: document.getElementById('winnerText'),
  playAgainBtn: document.getElementById('playAgainBtn'),
  eventOverlay: document.getElementById('eventOverlay'),
  eventIcon: document.getElementById('eventIcon'),
  eventTitle: document.getElementById('eventTitle'),
  eventText: document.getElementById('eventText'),
  eventOptions: document.getElementById('eventOptions'),
  eventContinueBtn: document.getElementById('eventContinueBtn')
};

document.querySelectorAll('#setup .mode-btn').forEach(btn => btn.addEventListener('click', () => startGame(Number(btn.dataset.players))));
els.restartBtn.addEventListener('click', () => restartSameMode());
els.playAgainBtn.addEventListener('click', () => restartSameMode());
els.eventContinueBtn.addEventListener('click', () => closeEventModal(true));

function startGame(playerCount) {
  clearInterval(state.timerInterval);
  state.playerCount = playerCount;
  state.players = PLAYER_SETUP[playerCount].map(p => ({...p, pieces:[...p.pieces], timeBonusNext:0, timePenaltyNext:0}));
  const meta = TEAM_META_BY_MODE[playerCount];
  state.teams = {
    a: { id:'a', name:meta.a.name, energy:START_ENERGY, score:0, flagHome:true, inventory:[] },
    b: { id:'b', name:meta.b.name, energy:START_ENERGY, score:0, flagHome:true, inventory:[] }
  };
  state.pieces = [];
  state.board = Array.from({length:SIZE},()=>Array(SIZE).fill(null));
  state.flags = {
    a: { r: meta.a.flag.r, c: meta.a.flag.c, home:true, carrier:null },
    b: { r: meta.b.flag.r, c: meta.b.flag.c, home:true, carrier:null }
  };
  state.currentPlayerIndex = -1;
  state.firstPlayerIndex = -1;
  state.roundNumber = 0;
  state.ownerTurnCount = Object.fromEntries(state.players.map(p=>[p.id,0]));
  state.timerMax = TURN_SECONDS;
  state.timerPaused = false;
  state.eventModal = null;
  els.eventOverlay.classList.add('hidden');
  state.selectedPieceId = null;
  state.legalMoves = [];
  state.lastMove = null;
  state.winner = null;
  state.gameOver = false;
  state.log = [];
  const shuffledFindKinds = HIDDEN_FIND_SPAWNS.map(a=>a.kind).sort(()=>Math.random()-0.5);
  state.findSpots = HIDDEN_FIND_SPAWNS.map((a,i)=>({ ...a, kind:shuffledFindKinds[i], pair:null, revealed:false, used:false }));
  const portalSpots = state.findSpots.filter(s=>s.kind==='portal');
  if(portalSpots.length===2){ portalSpots[0].pair=portalSpots[1].id; portalSpots[1].pair=portalSpots[0].id; }
  state.groundItems = [];
  state.ancientObjects = [];

  createPieces(playerCount);
  state.log = [];
  els.setup.classList.add('hidden');
  els.game.classList.remove('hidden');
  els.gameOver.classList.add('hidden');
  addLog(`<b>Игра началась.</b> ${playerCount===4?'Режим 2×2: красные + синие против зелёных + жёлтых. На поле 4 отдельные армии — по 8 фигур в каждом углу.':'Режим 1×1: красная и синяя армии.'} У каждой команды ${START_ENERGY} энергии.`);
  addLog('На поле спрятаны 13 находок. Все они выглядят одинаковыми точками. События раскрываются при посещении клетки.');
  addLog('Переносимую находку нужно доставить на любую базу. После доставки можно активировать её сразу или сохранить в общем инвентаре команды. Использовать предмет может только подобравший его игрок, в любой свой ход. Активация не тратит энергию, но занимает ход.');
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
        artifact:null,
        cargo:null,
        rootedUntilTurn:0,
        silencedUntilTurn:0,
        moveBonusNext:false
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

function isSilenced(piece){
  return !!piece && (state.ownerTurnCount[piece.owner] || 0) < (piece.silencedUntilTurn || 0);
}

function applyTurnStartEffects(player){
  if(!player) return;
  const team = getTeam(player.team);
  const guardians = state.pieces.filter(p => p.alive && p.owner===player.id && p.type==='guardian' && !isSilenced(p)).length;
  if(guardians){
    team.energy += guardians;
    addLog(`<b>${player.name}</b>: Хранители принесли +${guardians} энергии.`);
  }
}

function resolveRoundEffects(){
  state.roundNumber += 1;
  for(const object of state.ancientObjects){
    const occupantId = state.board[object.r]?.[object.c];
    const occupant = occupantId ? getPiece(occupantId) : null;
    if(!occupant?.alive) continue;
    const team = getTeam(occupant.team);
    if(object.type==='source'){
      team.energy += 1;
      addLog(`🔋 ${team.name} удерживает Источник: +1 энергия.`);
    } else if(object.type==='obelisk'){
      team.energy += 2;
      addLog(`🗿 ${team.name} удерживает Обелиск: +2 энергии.`);
    } else if(object.type==='altar'){
      if(state.roundNumber-(object.lastUsedRound||0)>=3 && reviveOnePiece(occupant.team,null)){
        object.lastUsedRound=state.roundNumber;
        addLog(`🏛️ Алтарь возрождения вернул фигуру команды ${team.name}.`);
      }
    } else if(object.type==='timeSeal'){
      const enemyTeam = occupant.team==='a' ? 'b' : 'a';
      state.players.filter(p=>p.team===enemyTeam).forEach(p=>p.timePenaltyNext = Math.max(p.timePenaltyNext || 0, 3));
      addLog(`⏳ Печать времени замедлила команду ${getTeam(enemyTeam).name}: на следующем ходу −3 секунды.`);
    }
  }
}

function startTurn(){
  if(state.gameOver) return;
  const player = currentPlayer();
  if(!player) return;
  state.ownerTurnCount[player.id] = (state.ownerTurnCount[player.id] || 0) + 1;
  const bonus = player.timeBonusNext || 0;
  const penalty = player.timePenaltyNext || 0;
  player.timeBonusNext = 0;
  player.timePenaltyNext = 0;
  state.timerMax = Math.max(5, TURN_SECONDS + bonus - penalty);
  state.timer = state.timerMax;
  state.timerPaused = false;
  state.selectedPieceId = null;
  state.legalMoves = [];
  applyTurnStartEffects(player);
  updateTurnLabel();
  renderAll();
  runTimer();
}

function runTimer(){
  clearInterval(state.timerInterval);
  state.timerPaused = false;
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

function pauseTimer(){
  clearInterval(state.timerInterval);
  state.timerPaused = true;
  updateTimer();
}

function updateTimer(){
  if(state.currentPlayerIndex < 0){
    els.timerValue.textContent = '—';
    els.timerBar.style.width = '0%';
    els.timerBar.style.background = '#64748b';
    return;
  }
  els.timerValue.textContent = state.timerPaused ? `${state.timer} ⏸` : state.timer;
  const pct = Math.max(0, state.timer / Math.max(1,state.timerMax) * 100);
  els.timerBar.style.width = `${pct}%`;
  els.timerBar.style.background = state.timer <= 3 ? '#ef4444' : state.timer <= 6 ? '#f59e0b' : '#22c55e';
}

function timeoutTurn(){
  const player = currentPlayer();
  if(!player) return;
  const team = getTeam(player.team);
  if(team.energy > 0) team.energy -= 1;
  addLog(`<b>${player.name}</b> не успел сделать ход. -1 энергии и передача хода.`);
  nextTurn();
}

function nextTurn(){
  if(state.gameOver || state.eventModal) return;
  if(state.currentPlayerIndex < 0) return;
  const nextIndex = (state.currentPlayerIndex + 1) % state.players.length;
  const completedRound = nextIndex === state.firstPlayerIndex;
  state.currentPlayerIndex = nextIndex;
  if(completedRound) resolveRoundEffects();
  startTurn();
}

function updateTurnLabel(){
  const p = currentPlayer();
  if(!p){
    els.turnLabel.textContent = state.playerCount===4 ? 'Первый ход — переместите фигуру любого цвета' : 'Первый ход — переместите любую фигуру';
    return;
  }
  const team = getTeam(p.team);
  els.turnLabel.textContent = `${p.name} · ${team.name} · энергия команды: ${team.energy}${state.timerPaused?' · событие — пауза':''}`;
}

function renderAll(){
  renderTeams();
  renderBoard();
  renderSelected();
  renderInventory();
  renderLog();
  updateTurnLabel();
}

function renderTeams(){
  const meta=teamMeta();
  const activePlayer=currentPlayer();
  const html = ['a','b'].map(teamId=>{
    const team=getTeam(teamId);
    const teamPlayers=state.players.filter(p=>p.team===teamId);
    const active=activePlayer?.team===teamId?'active':'';
    const playerChips=teamPlayers.map(p=>{
      const isActive=activePlayer?.id===p.id;
      const accent=({red:'#ef4444',green:'#22c55e',blue:'#3b82f6',yellow:'#facc15'})[p.color]||'#f59e0b';
      return `<span class="player-chip ${isActive?'active':''} player-${p.color}" style="--player-accent:${accent}"><i></i>${p.name} · ${colorName(p.color)} · 8 фигур${isActive?' · ХОДИТ':''}</span>`;
    }).join('');
    const base=meta[teamId].base;
    const flag=state.flags[teamId];
    const baseName=CORNER_NAMES[posKey(base.r,base.c)] || 'поле';
    const flagName=CORNER_NAMES[posKey(flag.r,flag.c)] || 'поле';
    const itemCount=(team.inventory||[]).length;
    return `<div class="team-card team-${teamId} ${active}">
      <div class="team-main"><span class="swatch"></span><div><div class="team-name">${team.name}</div><div class="team-players">${playerChips}</div><div class="players-line">База: ${baseName} · Флаг: ${flagName} · Предметов: ${itemCount}</div></div></div>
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
      const spot = state.findSpots.find(a=>!a.used && a.r===r && a.c===c);
      const ancient = state.ancientObjects.find(o=>o.r===r && o.c===c);
      const groundItem = state.groundItems.find(o=>o.r===r && o.c===c);
      if(spot && !spot.revealed && !spot.used){ cellClasses.push('artifact-cell'); label += '<span class="artifact-dot" title="Неизвестная находка" aria-label="Неизвестная находка"></span>'; }
      if(ancient){ cellClasses.push('ancient-cell'); label += `<span class="ancient-symbol" title="${ancient.name}">${ancient.icon}</span>`; }
      if(groundItem){ label += `<span class="ground-item" title="${groundItem.title}">${groundItem.icon}</span>`; }
      const pieceId = state.board[r][c];
      const piece = pieceId ? getPiece(pieceId) : null;
      let inner = label;
      if(piece){
        const selected = piece.id===state.selectedPieceId ? 'current' : '';
        const shielded = piece.shielded ? 'shielded' : '';
        const carrier = piece.carrier ? 'carrier' : '';
        const hasArtifact = piece.artifact ? 'has-artifact' : '';
        const boots = piece.artifact==='boots' ? 'has-boots' : '';
        const carrying = piece.cargo ? 'carrying-cargo' : '';
        const ownerTurnNow = state.ownerTurnCount[piece.owner] || 0;
        const rooted = ownerTurnNow>0 && ownerTurnNow === (piece.rootedUntilTurn || -1) ? 'rooted' : '';
        inner += `<div class="piece ${piece.color} ${selected} ${shielded} ${carrier} ${hasArtifact} ${boots} ${carrying} ${rooted}" title="${pieceTooltip(piece)}">${PIECES[piece.type].short}</div>`;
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
  const artifact=piece.artifact ? ` · ${ARTIFACT_TYPES[piece.artifact]?.name || piece.artifact}` : '';
  const cargo=piece.cargo ? ` · груз: ${piece.cargo.title}` : '';
  return `${PIECES[piece.type].name} · ${owner}${flag}${artifact}${cargo}`;
}

function isBaseCell(r,c){
  return Object.values(teamMeta()).some(meta=>meta.base.r===r && meta.base.c===c);
}

function canActivateCargo(piece){
  return !!piece && piece.alive && piece.cargo && piece.cargo.delivered && piece.cargo.recipientId===piece.owner && isBaseCell(piece.r,piece.c);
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
  if(piece.shielded) text += '<br>🛡 Щит: один захват';
  if(piece.artifact==='boots') text += '<br>👢 Сапоги активированы: +1 к дальности';
  if(piece.cargo){
    text += `<br>🎒 Груз: ${piece.cargo.icon} <b>${piece.cargo.title}</b>`;
    if(canActivateCargo(piece)){
      text += '<br><span class="cargo-ready">Доставлено. Выберите: активировать сейчас или сохранить в инвентаре команды.</span>';
    } else {
      text += '<br><span class="cargo-note">Доставьте фигуру до любой базы.</span>';
    }
  }
  const ownTurn = currentPlayer()?.id===piece.owner;
  const ownerTurns = state.ownerTurnCount[piece.owner] || 0;
  if(piece.rootedUntilTurn===ownerTurns && ownerTurns>0) text += '<br>🪤 Фигура скована до конца текущего хода.';
  if(isSilenced(piece)) text += '<br>🔇 Особая способность временно отключена.';
  els.selectedInfo.innerHTML=text;
  const buttons=[];
  if(ownTurn && piece.type==='symbiont' && !isSilenced(piece)){
    buttons.push(`<button class="action-btn" data-action="shield" ${canShield(piece)?'':'disabled'}>🛡 Защитить соседнего союзника — 2 энергии</button>`);
  }
  if(ownTurn && piece.type==='matrix' && !isSilenced(piece)){
    const opts=['guardian','devourer','symbiont','loner'].map(type=>`<button class="action-btn" data-transform="${type}" ${canTransform(piece,type)?'':'disabled'}>✦ Превратить Воина → ${PIECES[type].name} — 5 энергии</button>`).join('');
    buttons.push(opts);
  }
  if(buttons.length===0) buttons.push('<div class="players-line">Для этой фигуры сейчас нет доступного действия.</div>');
  els.actionButtons.innerHTML=buttons.join('');
  els.actionButtons.querySelectorAll('[data-action="shield"]').forEach(btn=>btn.addEventListener('click',()=>shieldAction(piece.id)));
  els.actionButtons.querySelectorAll('[data-transform]').forEach(btn=>btn.addEventListener('click',()=>transformAction(piece.id,btn.dataset.transform)));
}

function renderInventory(){
  if(!els.inventoryPanel) return;
  const activePlayer=currentPlayer();
  const html=['a','b'].map(teamId=>{
    const team=getTeam(teamId);
    if(!team) return '';
    const teamPlayers=state.players.filter(p=>p.team===teamId);
    const playerNames=teamPlayers.map(p=>p.name).join(' + ');
    const items=team.inventory||[];
    let body='';
    if(!items.length){
      body='<div class="inventory-empty">Пока нет сохранённых предметов.</div>';
    } else {
      body=`<div class="inventory-list">${items.map(item=>{
        const owner=getPlayer(item.ownerId);
        const isOwnerTurn=!!activePlayer && activePlayer.id===item.ownerId;
        const canUse=isOwnerTurn && canUseItemNow(item,owner);
        const reason=!isOwnerTurn
          ? `Нашёл: ${owner?.name||'неизвестный игрок'}. Использовать может только он, в свой ход.`
          : canUse ? 'Можно использовать сейчас. Активация занимает ход.' : itemUnavailableReason(item,owner);
        return `<div class="inventory-item">
          <div class="inventory-item-main"><b>${item.icon} ${item.title}</b><div class="inventory-description">${item.description||''}</div><div class="inventory-hint">${reason}</div></div>
          <button class="action-btn inventory-use-btn" data-inventory-id="${item.id}" ${canUse?'':'disabled'}>Использовать</button>
        </div>`;
      }).join('')}</div>`;
    }
    return `<section class="team-inventory team-inventory-${teamId} ${activePlayer?.team===teamId?'active':''}">
      <div class="team-inventory-heading"><b>${team.name}</b><span>${playerNames}</span></div>${body}
    </section>`;
  }).join('');
  els.inventoryPanel.innerHTML=`<div class="inventory-shared-note">Предметы видны всей команде. Активировать предмет может только игрок, который его нашёл, в любой свой ход.</div><div class="inventory-teams">${html}</div>`;
  els.inventoryPanel.querySelectorAll('[data-inventory-id]').forEach(btn=>btn.addEventListener('click',()=>beginInventoryUse(btn.dataset.inventoryId)));
}
function itemUnavailableReason(item,player){
  if(item.type==='revive' && !canReviveOnePiece(player.team,player.id)){
    return state.pieces.some(p=>!p.alive&&p.owner===player.id) ? 'Нет свободной клетки в стартовой зоне.' : 'Пока нет потерянных фигур этого игрока.';
  }
  if(item.type==='shield' && !state.pieces.some(p=>p.alive&&p.owner===player.id&&!p.shielded)) return 'Все ваши живые фигуры уже защищены.';
  if(item.type==='boots' && !state.pieces.some(p=>p.alive&&p.owner===player.id&&p.artifact!=='boots')) return 'Нет фигуры, которой можно выдать Сапоги.';
  return 'Сейчас использовать нельзя.';
}

function canUseItemNow(item,player){
  if(!item||!player) return false;
  if(item.type==='shield') return state.pieces.some(p=>p.alive&&p.owner===player.id&&!p.shielded);
  if(item.type==='boots') return state.pieces.some(p=>p.alive&&p.owner===player.id&&p.artifact!=='boots');
  if(item.type==='revive') return canReviveOnePiece(player.team,player.id);
  return ['timeScroll','core'].includes(item.type);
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
  const ownerTurn=state.ownerTurnCount[piece.owner] || 0;
  if(piece.rootedUntilTurn===ownerTurn && ownerTurn>0) return [];
  const bonus = (piece.artifact==='boots' ? 1 : 0) + (piece.moveBonusNext ? 1 : 0);
  if(piece.carrier || piece.cargo) return getMovesWithRange(piece,1,'any',false);
  switch(piece.type){
    case 'warrior':
    case 'guardian':
    case 'symbiont':
    case 'matrix': return getMovesWithRange(piece,1+bonus);
    case 'devourer': return getMovesWithRange(piece,2+bonus,'orthogonal');
    case 'loner': {
      const allied = adjacentPieces(piece).some(p=>p.team===piece.team && p.alive);
      const lonerRange = isSilenced(piece) ? 2 : (allied ? 2 : 3);
      return getMovesWithRange(piece,lonerRange+bonus,'any',true);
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
      if(!pathClear(piece,dr,dc,mode)) continue;
      const r=piece.r+dr,c=piece.c+dc;
      if(!inBounds(r,c)) continue;
      const targetId=state.board[r][c];
      const target=targetId?getPiece(targetId):null;
      if(target && target.alive){
        if(target.team===piece.team) continue;
        if(piece.type==='matrix') continue;
        if(piece.carrier || piece.cargo) continue;
        result.push({r,c,type:'capture',targetId:target.id});
      } else {
        result.push({r,c,type:'move'});
      }
    }
  }
  return result;
}

function pathClear(piece,dr,dc,mode){
  const steps=Math.max(Math.abs(dr),Math.abs(dc));
  if(steps<=1) return true;
  const sr=Math.sign(dr), sc=Math.sign(dc);
  // Союзные фигуры можно перепрыгивать. Вражеские фигуры остаются непроходимыми.
  for(let i=1;i<steps;i++){
    const rr=piece.r+sr*i, cc=piece.c+sc*i;
    if(!inBounds(rr,cc)) return false;
    const id=state.board[rr][cc];
    if(!id) continue;
    const blocker=getPiece(id);
    if(blocker?.alive && blocker.team===piece.team) continue;
    return false;
  }
  return true;
}

function openEventModal({icon='✨', title='Событие', text='', options=null, onContinue=null}){
  clearInterval(state.timerInterval);
  state.timerPaused = true;
  state.eventModal = {onContinue};
  els.eventIcon.textContent = icon;
  els.eventTitle.textContent = title;
  els.eventText.innerHTML = text;
  els.eventOptions.innerHTML = '';
  if(options && options.length){
    els.eventContinueBtn.classList.add('hidden');
    options.forEach(option=>{
      const button=document.createElement('button');
      button.className='action-btn event-choice';
      button.textContent=option.label;
      button.disabled=!!option.disabled;
      if(option.title) button.title=option.title;
      button.addEventListener('click',()=>{
        if(button.disabled) return;
        closeEventModal(false);
        option.action();
      });
      els.eventOptions.appendChild(button);
    });
  } else {
    els.eventContinueBtn.classList.remove('hidden');
  }
  els.eventOverlay.classList.remove('hidden');
  updateTurnLabel();
  updateTimer();
}

function closeEventModal(continueTurn=true){
  if(!state.eventModal) return;
  const callback=state.eventModal.onContinue;
  state.eventModal=null;
  els.eventOverlay.classList.add('hidden');
  els.eventOptions.innerHTML='';
  state.timerPaused=false;
  if(continueTurn){
    if(typeof callback==='function') callback();
    else nextTurn();
  }
}

function placeCargo(piece, cargo){
  const prepared={...cargo, delivered:false, recipientId:piece.owner};
  if(!piece.cargo && !piece.carrier){
    piece.cargo=prepared;
    addLog(`<b>${getPlayer(piece.owner).name}</b> подобрал груз: ${prepared.icon} ${prepared.title}. Его нужно доставить на любую базу.`);
  } else {
    state.groundItems.push({...prepared, id:`ground-${Date.now()}-${Math.random()}`, recipientId:null, r:piece.r, c:piece.c});
    addLog(`${prepared.icon} ${prepared.title} остался на клетке ${piece.r+1}:${piece.c+1}: фигура уже несёт флаг или другой груз.`);
  }
}

function collectGroundItemAt(piece){
  if(piece.cargo || piece.carrier) return null;
  const itemIndex=state.groundItems.findIndex(item=>item.r===piece.r && item.c===piece.c);
  if(itemIndex<0) return null;
  const [item]=state.groundItems.splice(itemIndex,1);
  piece.cargo={...item, delivered:false, recipientId:piece.owner};
  addLog(`<b>${getPlayer(piece.owner).name}</b> подобрал оставленный груз: ${item.icon} ${item.title}.`);
  return item;
}

function dropCargoFromPiece(piece){
  if(!piece.cargo) return;
  const cargo=piece.cargo;
  state.groundItems.push({...cargo,delivered:false,id:`ground-${Date.now()}-${Math.random()}`,recipientId:null,r:piece.r,c:piece.c});
  addLog(`${cargo.icon} ${cargo.title} выпал на клетку ${piece.r+1}:${piece.c+1}. Его может подобрать другая фигура.`);
  piece.cargo=null;
}

function makeCargo(type){
  const data=ARTIFACT_TYPES[type];
  return {type,title:data.name,icon:data.icon,description:data.description};
}

function chooseRandom(items){ return items[Math.floor(Math.random()*items.length)]; }

function triggerTreasure(piece){
  const reward=chooseRandom([
    {type:'energy',amount:5,text:'В сундуке оказалось 5 единиц энергии. Команда получает +5 энергии.'},
    {type:'energy',amount:10,text:'В сундуке оказалось 10 единиц энергии. Команда получает +10 энергии.'},
    {type:'cargo',cargo:'shield',text:'В сундуке найден Щит. Его нужно доставить на любую базу и активировать там.'},
    {type:'cargo',cargo:'boots',text:'В сундуке найдены Сапоги. Доставьте их на любую базу, чтобы навсегда увеличить дальность этой фигуры на 1 клетку.'},
    {type:'cargo',cargo:'revive',text:'В сундуке найден Эликсир возрождения. Доставьте его на любую базу. Активировать сможет только игрок, который подобрал эликсир.'}
  ]);
  if(reward.type==='energy') getTeam(piece.team).energy+=reward.amount;
  else placeCargo(piece,makeCargo(reward.cargo));
  addLog(`💰 ${getPlayer(piece.owner).name} открыл Клад.`);
  return {icon:'💰',title:'Клад',text:reward.text};
}

function triggerMystery(piece){
  const player=getPlayer(piece.owner);
  const result=chooseRandom([
    {id:'energyUp',text:'Энергетический всплеск! Команда получает +7 энергии.',run:()=>getTeam(piece.team).energy+=7},
    {id:'energyDown',text:'Энергетическая утечка! Команда теряет 5 энергии.',run:()=>getTeam(piece.team).energy=Math.max(0,getTeam(piece.team).energy-5)},
    {id:'time',text:'Временной подарок! На следующий ход этого игрока таймер увеличится на 5 секунд.',run:()=>player.timeBonusNext=(player.timeBonusNext||0)+5},
    {id:'blessing',text:'Благословение скорости! Следующее перемещение этой фигуры получит +1 клетку к дальности.',run:()=>piece.moveBonusNext=true},
    {id:'silence',text:'Магическое безмолвие! У случайной фигуры противника отключается особая способность на один её следующий ход.',run:()=>silenceRandomEnemy(piece.team,1)},
    {id:'protection',text:'Древняя защита! Эта фигура получает щит, который блокирует один захват.',run:()=>piece.shielded=true},
    {id:'scroll',text:'Вы нашли Свиток времени. Доставьте его на любую базу: там можно активировать свиток сразу или сохранить в общем инвентаре команды. При активации он даст +10 секунд на ваш следующий ход.',run:()=>placeCargo(piece,makeCargo('timeScroll'))}
  ]);
  result.run();
  addLog(`❓ ${getPlayer(piece.owner).name} раскрыл Тайну.`);
  return {icon:'❓',title:'Тайна',text:result.text};
}

function silenceRandomEnemy(team, turns){
  const enemies=state.pieces.filter(p=>p.alive && p.team!==team);
  if(!enemies.length) return;
  const target=chooseRandom(enemies);
  const count=state.ownerTurnCount[target.owner]||0;
  target.silencedUntilTurn=Math.max(target.silencedUntilTurn||0,count+turns+1);
  addLog(`🔇 ${PIECES[target.type].name} игрока ${getPlayer(target.owner).name} временно лишился особой способности.`);
}

function triggerTrap(piece){
  const player=getPlayer(piece.owner);
  const currentCount=state.ownerTurnCount[player.id]||0;
  const trap=chooseRandom([
    {text:'Капкан! Фигура не сможет перемещаться в свой следующий ход.',run:()=>piece.rootedUntilTurn=currentCount+1},
    {text:'Магическая печать! Особая способность фигуры отключена на два следующих хода её владельца.',run:()=>piece.silencedUntilTurn=currentCount+3},
    {text:'Энергетическая ловушка! Команда теряет 5 энергии.',run:()=>getTeam(piece.team).energy=Math.max(0,getTeam(piece.team).energy-5)},
    {text:'Сеть! Фигура не сможет перемещаться в свой следующий ход, а её особая способность будет отключена на один ход.',run:()=>{piece.rootedUntilTurn=currentCount+1;piece.silencedUntilTurn=currentCount+2}}
  ]);
  trap.run();
  addLog(`🪤 ${getPlayer(piece.owner).name} попал в ловушку.`);
  return {icon:'🪤',title:'Ловушка',text:trap.text};
}

function revealPortalPair(spot,piece){
  const pair=state.findSpots.find(s=>s.id===spot.pair);
  spot.revealed=true; spot.used=true;
  if(pair){ pair.revealed=true; pair.used=true; }
  const first={id:'portal-a',type:'portal',name:'Портал',icon:'🌀',r:spot.r,c:spot.c,pairId:'portal-b'};
  const second={id:'portal-b',type:'portal',name:'Портал',icon:'🌀',r:pair.r,c:pair.c,pairId:'portal-a'};
  if(!state.ancientObjects.some(o=>o.type==='portal')) state.ancientObjects.push(first,second);
  let result='Вы обнаружили портал. Теперь обе точки портала видны и остаются на поле. Через них можно перемещаться повторно.';
  if(!piece.carrier && !state.board[pair.r][pair.c]){
    state.board[piece.r][piece.c]=null;
    piece.r=pair.r; piece.c=pair.c;
    state.board[piece.r][piece.c]=piece.id;
    result+=' Портал перенёс вашу фигуру ко второму выходу.';
    addLog(`🌀 ${getPlayer(piece.owner).name} прошёл через открывшийся портал.`);
  } else if(piece.carrier){
    result+=' Фигура несёт флаг и не может пользоваться порталом.';
  } else {
    result+=' Второй выход занят, поэтому перемещение не произошло.';
  }
  return {icon:'🌀',title:'Портал открыт',text:result};
}

function revealSource(piece,spot){
  spot.revealed=true; spot.used=true;
  state.ancientObjects.push({id:`source-${spot.id}`,type:'source',name:'Источник энергии',icon:'🔋',r:spot.r,c:spot.c});
  getTeam(piece.team).energy+=2;
  addLog(`🔋 ${getPlayer(piece.owner).name} обнаружил Источник: сразу +2 энергии. Пока союзная фигура удерживает его, команда получает +1 энергию за полный раунд.`);
  return {icon:'🔋',title:'Источник энергии',text:'Вы обнаружили источник. Команда сразу получает +2 энергии. Если в начале полного раунда на клетке стоит союзная фигура, команда получает ещё +1 энергию за этот раунд. Если клетку займёт противник, источник будет работать на него.'};
}

function revealAncientObject(piece,spot){
  spot.revealed=true; spot.used=true;
  const type=chooseRandom(['obelisk','altar','timeSeal']);
  const data=ANCIENT_OBJECT_DATA[type];
  state.ancientObjects.push({id:`ancient-${spot.id}`,type,name:data.name,icon:data.icon,r:spot.r,c:spot.c,lastUsedRound:state.roundNumber-2});
  addLog(`🗿 ${getPlayer(piece.owner).name} обнаружил древний объект: ${data.name}.`);
  return {icon:data.icon,title:data.name,text:data.description+' Объект остаётся на поле. Его сила действует на команду, чья фигура удерживает эту клетку в начале полного раунда.'};
}

function triggerHiddenFind(piece,spot){
  switch(spot.kind){
    case 'treasure': spot.used=true; return triggerTreasure(piece);
    case 'mystery': spot.used=true; return triggerMystery(piece);
    case 'trap': spot.used=true; return triggerTrap(piece);
    case 'portal': return revealPortalPair(spot,piece);
    case 'source': return revealSource(piece,spot);
    case 'ancient': return revealAncientObject(piece,spot);
    case 'core':
      spot.used=true;
      placeCargo(piece,makeCargo('core'));
      addLog(`⚛️ ${getPlayer(piece.owner).name} обнаружил Древнее ядро. Его нужно доставить на любую базу.`);
      return {icon:'⚛️',title:'Древнее ядро',text:'Редчайшая находка! Доставьте ядро на любую базу. После доставки можно выбрать одну из трёх наград сразу или сохранить ядро в общем инвентаре команды и использовать позднее. Активировать его может только игрок, который подобрал ядро.'};
    default:
      spot.used=true;
      return {icon:'✨',title:'Пустая находка',text:'На этой клетке ничего не оказалось.'};
  }
}

function activateAncientObject(piece){
  const object=state.ancientObjects.find(o=>o.type==='portal' && o.r===piece.r && o.c===piece.c);
  if(!object || piece.carrier) return false;
  const pair=state.ancientObjects.find(o=>o.id===object.pairId);
  if(!pair) return false;
  if(state.board[pair.r][pair.c]){
    addLog('🌀 Портал заблокирован: второй выход занят.');
    return false;
  }
  state.board[piece.r][piece.c]=null;
  piece.r=pair.r; piece.c=pair.c;
  state.board[piece.r][piece.c]=piece.id;
  addLog(`<b>${getPlayer(piece.owner).name}</b>: ${PIECES[piece.type].name} прошёл через портал.`);
  return true;
}

function findRevivalTarget(team, ownerId){
  const deadPieces=state.pieces.filter(p=>!p.alive && p.team===team && (!ownerId || p.owner===ownerId));
  for(const dead of deadPieces){
    const owner=getPlayer(dead.owner);
    const zone=START_ZONES[owner.color] || START_LAYOUT;
    const free=zone.find(cell=>!state.board[cell.r][cell.c]);
    if(free) return {dead,owner,free};
  }
  return null;
}

function canReviveOnePiece(team, ownerId){
  return !!findRevivalTarget(team,ownerId);
}

function reviveOnePiece(team, ownerId){
  const target=findRevivalTarget(team,ownerId);
  if(!target) return false;
  const {dead,owner,free}=target;
  dead.alive=true;
  dead.r=free.r; dead.c=free.c;
  dead.carrier=null; dead.cargo=null; dead.artifact=null; dead.shielded=false;
  dead.rootedUntilTurn=0; dead.silencedUntilTurn=0; dead.moveBonusNext=false;
  state.board[dead.r][dead.c]=dead.id;
  addLog(`✨ ${PIECES[dead.type].name} игрока ${owner.name} возвращён на поле.`);
  return true;
}

function getItemFromSource(source){
  if(!source) return null;
  if(source.kind==='cargo') return getPiece(source.pieceId)?.cargo || null;
  if(source.kind==='inventory'){
    const player=getPlayer(source.ownerId);
    const team=player ? getTeam(player.team) : null;
    return team?.inventory?.find(item=>item.id===source.itemId && item.ownerId===source.ownerId) || null;
  }
  return null;
}

function consumeItemSource(source){
  if(source.kind==='cargo'){
    const piece=getPiece(source.pieceId);
    if(piece) piece.cargo=null;
  } else if(source.kind==='inventory'){
    const player=getPlayer(source.ownerId);
    const team=player ? getTeam(player.team) : null;
    if(team) team.inventory=(team.inventory||[]).filter(item=>item.id!==source.itemId);
  }
}

function finishItemUse(source,message){
  const item=getItemFromSource(source);
  if(!item) return;
  const owner=getPlayer(source.ownerId);
  const title=item.title;
  consumeItemSource(source);
  addLog(`✨ <b>${owner?.name||'Игрок'}</b> использовал ${title}. ${message}`);
  renderAll();
  nextTurn();
}

function saveCargoToInventory(piece){
  if(!piece?.alive || !canActivateCargo(piece)) return;
  const player=getPlayer(piece.owner);
  if(!player) return;
  const cargo=piece.cargo;
  const team=getTeam(player.team);
  const stored={...cargo,id:`inv-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,ownerId:player.id,savedAtRound:state.roundNumber};
  team.inventory=team.inventory||[];
  team.inventory.push(stored);
  piece.cargo=null;
  addLog(`🎒 <b>${player.name}</b> сохранил ${stored.icon} ${stored.title} в общем инвентаре команды. Предмет виден союзнику, но активировать его может только ${player.name}.`);
  renderAll();
  nextTurn();
}

function cargoSource(piece){
  return {kind:'cargo',pieceId:piece.id,ownerId:piece.owner};
}

function moveDeliveredCargoToInventory(piece){
  const cargo=piece?.cargo;
  if(!piece || !piece.alive || !cargo) return null;
  const player=getPlayer(piece.owner);
  if(!player) return null;
  const team=getTeam(player.team);
  const stored={...cargo,id:`inv-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,ownerId:player.id,savedAtRound:state.roundNumber,delivered:true};
  team.inventory=team.inventory||[];
  team.inventory.push(stored);
  piece.cargo=null;
  return stored;
}

function showCargoDeliveryChoice(item){
  if(!item) return;
  const owner=getPlayer(item.ownerId);
  if(!owner) return;
  const usable=canUseItemNow(item,owner);
  const reason=itemUnavailableReason(item,owner);
  openEventModal({
    icon:item.icon,
    title:`${item.title} доставлен на базу!`,
    text:`<b>${owner.name}</b>, груз доставлен. Выберите: использовать его сейчас или оставить в инвентаре. Он останется у вас и может быть использован в любой ваш ход позже. Использование не расходует энергию, но занимает ход.`,
    options:[
      {label:`✨ Активировать сейчас: ${item.title}`,disabled:!usable,title:usable?'':reason,action:()=>beginItemUse({kind:'inventory',itemId:item.id,ownerId:item.ownerId})},
      {label:'🎒 Сохранить на потом',action:()=>{ addLog(`🎒 <b>${owner.name}</b> сохранил ${item.icon} ${item.title} в инвентаре команды.`); renderAll(); nextTurn(); }}
    ]
  });
}

function showCoreRewardChoice(source){
  const item=getItemFromSource(source);
  const owner=getPlayer(source.ownerId);
  if(!item || item.type!=='core' || !owner) return;
  const revivalTarget=findRevivalTarget(owner.team,null);
  const reviveDisabled=!revivalTarget;
  const reviveReason=!state.pieces.some(p=>!p.alive&&p.team===owner.team)
    ? 'Пока нет потерянных союзных фигур.'
    : 'Нет свободной клетки в стартовой зоне для возвращения фигуры.';
  openEventModal({
    icon:'⚛️',title:'Древнее ядро — выберите награду',
    text:`<b>${owner.name}</b>, вы доставили Древнее ядро на базу. Выберите одну награду сейчас или сохраните ядро в инвентаре и используйте позже.`,
    options:[
      {label:'💎 Получить +20 энергии команде',action:()=>{getTeam(owner.team).energy+=20;finishItemUse(source,'Древнее ядро: команда получила +20 энергии.');}},
      {label:reviveDisabled?'✨ Возродить союзную фигуру — пока недоступно':'✨ Возродить одну потерянную фигуру союзной команды',disabled:reviveDisabled,title:reviveDisabled?reviveReason:'Вернётся одна потерянная фигура любой из двух армий команды.',action:()=>{if(reviveOnePiece(owner.team,null)) finishItemUse(source,'Древнее ядро: одна союзная фигура возрождена.');}},
      {label:'🛡 Дать всем фигурам команды одноразовый щит',action:()=>{state.pieces.filter(p=>p.alive&&p.team===owner.team).forEach(p=>p.shielded=true);finishItemUse(source,'Древнее ядро: все союзные фигуры получили одноразовый щит.');}},
      {label:'🎒 Сохранить ядро на потом',action:()=>{addLog(`🎒 <b>${owner.name}</b> сохранил Древнее ядро в инвентарии команды.`);renderAll();nextTurn();}}
    ]
  });
}

function showPieceTargetChoice(source,item,targets,title,description,apply){
  const owner=getPlayer(source.ownerId);
  const options=targets.map(target=>({
    label:`${PIECES[target.type].short} ${PIECES[target.type].name} · ${target.r+1}:${target.c+1}`,
    action:()=>{
      apply(target);
      finishItemUse(source,`${item.title}: эффект применён к фигуре ${PIECES[target.type].name}.`);
    }
  }));
  openEventModal({icon:item.icon,title,text:`<b>${owner.name}</b>, ${description}`,options});
}

function beginItemUse(source){
  const item=getItemFromSource(source);
  const owner=getPlayer(source.ownerId);
  if(!item || !owner || currentPlayer()?.id!==owner.id || !canUseItemNow(item,owner)) return;

  if(item.type==='core'){
    showCoreRewardChoice(source);
    return;
  }
  if(item.type==='shield'){
    const targets=state.pieces.filter(p=>p.alive&&p.owner===owner.id&&!p.shielded);
    showPieceTargetChoice(source,item,targets,'Кому дать Щит?','выберите одну свою живую фигуру. Щит заблокирует один захват.',target=>target.shielded=true);
    return;
  }
  if(item.type==='boots'){
    const targets=state.pieces.filter(p=>p.alive&&p.owner===owner.id&&p.artifact!=='boots');
    showPieceTargetChoice(source,item,targets,'Кому дать Сапоги?','выберите одну свою живую фигуру. Её дальность движения увеличится на 1 клетку до конца игры.',target=>target.artifact='boots');
    return;
  }
  if(item.type==='revive'){
    if(reviveOnePiece(owner.team,owner.id)) finishItemUse(source,'Эликсир возрождения: ваша потерянная фигура вернулась на поле.');
    return;
  }
  if(item.type==='timeScroll'){
    owner.timeBonusNext=(owner.timeBonusNext||0)+10;
    finishItemUse(source,'Свиток времени: на ваш следующий ход добавлено 10 секунд.');
  }
}

function beginInventoryUse(itemId){
  const owner=currentPlayer();
  if(!owner) return;
  const team=getTeam(owner.team);
  const item=(team?.inventory||[]).find(entry=>entry.id===itemId && entry.ownerId===owner.id);
  if(!item) return;
  beginItemUse({kind:'inventory',itemId,ownerId:owner.id});
}

function performMove(pieceId,r,c){
  const piece=getPiece(pieceId);
  if(!piece || !piece.alive) return;
  const openingMove = state.currentPlayerIndex < 0;
  if(!openingMove && piece.owner!==currentPlayer()?.id) return;
  const legal=state.legalMoves.find(m=>m.r===r&&m.c===c);
  if(!legal) return;

  if(openingMove){
    const firstIndex=state.players.findIndex(player=>player.id===piece.owner);
    if(firstIndex < 0) return;
    state.currentPlayerIndex=firstIndex;
    state.firstPlayerIndex=firstIndex;
    state.ownerTurnCount[piece.owner]=1;
    const firstPlayer=state.players[firstIndex];
    addLog(`<b>${firstPlayer.name}</b> сделал первый ход и начинает игру.`);
    addLog(state.players.length===2 ? 'Дальше игроки ходят по очереди.' : 'Дальше игроки ходят по часовой стрелке.');
    applyTurnStartEffects(firstPlayer);
  }

  const from={r:piece.r,c:piece.c};
  const targetId=state.board[r][c];
  const target=targetId?getPiece(targetId):null;
  if(target && target.team!==piece.team){
    const captured=capturePiece(piece,target);
    if(!captured) return;
    if(state.gameOver) return;
  }

  state.board[piece.r][piece.c]=null;
  piece.r=r; piece.c=c;
  state.board[r][c]=piece.id;

  const team=piece.team;
  const enemyTeam=team==='a'?'b':'a';
  const enemyFlag=state.flags[enemyTeam];
  if(!piece.carrier && !piece.cargo && !enemyFlag.carrier && r===enemyFlag.r && c===enemyFlag.c){
    piece.carrier=`flag-${enemyTeam}`;
    enemyFlag.carrier=piece.id;
    enemyFlag.home=false;
    getTeam(enemyTeam).flagHome=false;
    addLog(`<b>${getPlayer(piece.owner).name}</b>: ${PIECES[piece.type].name} захватил флаг ${getTeam(enemyTeam).name}!`);
  }

  collectGroundItemAt(piece);
  let event=null;
  const spot=state.findSpots.find(s=>!s.used && s.r===piece.r && s.c===piece.c);
  if(spot){
    event=triggerHiddenFind(piece,spot);
  } else {
    const teleported=activateAncientObject(piece);
    if(teleported) collectGroundItemAt(piece);
  }

  const finalR=piece.r, finalC=piece.c;
  const ownFlag=state.flags[team];
  if(piece.carrier===`flag-${team}` && finalR===teamMeta()[team].base.r && finalC===teamMeta()[team].base.c){
    ownFlag.home=true;
    ownFlag.carrier=null;
    ownFlag.r=teamMeta()[team].flag.r;
    ownFlag.c=teamMeta()[team].flag.c;
    getTeam(team).flagHome=true;
    addLog(`🚩 <b>${getPlayer(piece.owner).name}</b> вернул свой флаг на базу. Носитель погиб, доставив его в безопасное место.`);
    state.board[piece.r][piece.c]=null;
    piece.alive=false;
    piece.carrier=null;
    piece.shielded=false;
    piece.artifact=null;
    piece.rootedUntilTurn=0;
    piece.silencedUntilTurn=0;
    piece.moveBonusNext=false;
  }

  let deliveredItem=null;
  if(piece.cargo && piece.cargo.recipientId===piece.owner && isBaseCell(finalR,finalC)){
    deliveredItem=moveDeliveredCargoToInventory(piece);
    if(deliveredItem){
      addLog(`📦 <b>${getPlayer(piece.owner).name}</b> доставил ${deliveredItem.icon} ${deliveredItem.title} на базу. Носитель погиб.`);
      state.board[piece.r][piece.c]=null;
      piece.alive=false;
      piece.carrier=null;
      piece.shielded=false;
      piece.artifact=null;
      piece.rootedUntilTurn=0;
      piece.silencedUntilTurn=0;
      piece.moveBonusNext=false;
    }
  }

  const ownBase=teamMeta()[team].base;
  if(piece.carrier===`flag-${enemyTeam}` && finalR===ownBase.r && finalC===ownBase.c){
    if(state.flags[team].home){
      addLog(`🏁 Флаг доставлен на базу! Носитель погиб, доставив его.`);
      state.board[piece.r][piece.c]=null;
      piece.alive=false;
      piece.carrier=null;
      winGame(team,piece);
      return;
    }
    addLog(`Нельзя завершить захват: собственный флаг команды ${getTeam(team).name} не на своей позиции.`);
  }

  if(piece.moveBonusNext) piece.moveBonusNext=false;
  if(piece.type==='devourer' && !isSilenced(piece)) devourerEffect(piece);
  addLog(`<b>${getPlayer(piece.owner).name}</b>: ${PIECES[piece.type].name} переместился на ${finalR+1}:${finalC+1}.`);
  state.lastMove={from,to:{r:finalR,c:finalC}};
  state.selectedPieceId=null;
  state.legalMoves=[];
  renderAll();
  if(deliveredItem){
    // При доставке груз уже записан в командный инвентарь, а носитель погиб.
    if(deliveredItem.type==='core') showCoreRewardChoice({kind:'inventory',itemId:deliveredItem.id,ownerId:deliveredItem.ownerId});
    else showCargoDeliveryChoice(deliveredItem);
  } else if(event){
    openEventModal(event);
  } else {
    nextTurn();
  }
}

const KILL_REWARD = {
  warrior: 2,
  guardian: 4,
  devourer: 5,
  symbiont: 4,
  loner: 4,
  matrix: 6
};

function capturePiece(attacker,target){
  // Своих и союзников уничтожать нельзя.
  if(!attacker || !target || attacker.team===target.team) return false;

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

  const victimType=target.type;
  const baseReward=KILL_REWARD[victimType] || 0;
  const carriedFlag=!!target.carrier;
  const flagBonus=carriedFlag ? 5 : 0;
  const reward=baseReward+flagBonus;

  if(target.cargo) dropCargoFromPiece(target);

  if(target.carrier){
    const flagTeam=target.carrier.replace('flag-','');
    const flag=state.flags[flagTeam];
    if(flagTeam===attacker.team && !attacker.carrier && !attacker.cargo){
      // Союзник уничтожил врага, который нёс наш флаг: флаг сразу переходит к убийце.
      flag.carrier=attacker.id;
      flag.home=false;
      flag.r=attacker.r;
      flag.c=attacker.c;
      getTeam(flagTeam).flagHome=false;
      attacker.carrier=`flag-${flagTeam}`;
      addLog(`🚩 <b>${getPlayer(attacker.owner).name}</b> отбил свой флаг! Флаг теперь у этой фигуры и останется с ней до возвращения на базу.`);
    } else {
      flag.carrier=null;
      flag.home=false;
      flag.r=target.r;
      flag.c=target.c;
      getTeam(flagTeam).flagHome=false;
      addLog(`🚩 Флаг ${getTeam(flagTeam).name} упал на клетку ${target.r+1}:${target.c+1}.`);
    }
  }

  state.board[target.r][target.c]=null;
  target.alive=false;
  target.carrier=null;

  const attackerTeam=getTeam(attacker.team);
  attackerTeam.energy += reward;
  addLog(`<b>${getPlayer(attacker.owner).name}</b> уничтожил ${PIECES[victimType].name} (${getPlayer(target.owner).name}). +${baseReward} энергии.`);
  if(flagBonus){
    addLog(`🚩 Бонус за уничтожение носителя флага: +5 энергии. Флаг остался на месте.`);
  }
  addLog(`⚡ ${attackerTeam.name}: всего +${reward} энергии.`);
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
  return !isSilenced(piece) && piece.type==='symbiont' && getTeam(piece.team).energy>=2 && adjacentPieces(piece).some(p=>p.team===piece.team && p.alive && !p.shielded);
}

function shieldAction(pieceId){
  const piece=getPiece(pieceId);
  if(!piece || piece.owner!==currentPlayer().id || piece.type!=='symbiont' || isSilenced(piece)) return;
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
  return !isSilenced(matrix) && matrix.type==='matrix' && getTeam(matrix.team).energy>=5 && adjacentPieces(matrix).some(p=>p.team===matrix.team && p.alive && p.type==='warrior') && ['guardian','devourer','symbiont','loner'].includes(type);
}

function transformAction(matrixId,type){
  const matrix=getPiece(matrixId);
  if(!matrix || matrix.owner!==currentPlayer().id || matrix.type!=='matrix' || isSilenced(matrix) || !canTransform(matrix,type)) return;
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
