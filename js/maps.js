(function () {
  window.NFS = window.NFS || {};

  // 모바일 세로화면 터치 최적화 10 x 12 타일 (480 x 576)
  const TILE_SIZE = 48;
  const COLS = 10;
  const ROWS = 12;

  function createBaseGrid(cols, rows, windowsCols, portalPositions) {
    const grid = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
          const isPortal = (portalPositions || []).some((p) => p.x === c && p.y === r);
          if (isPortal) {
            row.push('door');
          } else if (r === 0 && windowsCols.includes(c)) {
            row.push('window');
          } else {
            row.push('wall');
          }
        } else {
          row.push('floor');
        }
      }
      grid.push(row);
    }
    return grid;
  }

  const MACHINE_SLOTS = [
    { slotId: 'lab_m1', mapId: 'lab', label: '1실 메인 슬롯' },
    { slotId: 'lab_m2', mapId: 'lab', label: '1실 좌측 하단 슬롯' },
    { slotId: 'lab_m3', mapId: 'lab', label: '1실 우측 하단 슬롯' },
    { slotId: 'lab2_m1', mapId: 'lab2', label: '2실 상단 좌 슬롯' },
    { slotId: 'lab2_m2', mapId: 'lab2', label: '2실 상단 우 슬롯' },
    { slotId: 'lab2_m3', mapId: 'lab2', label: '2실 하단 좌 슬롯' },
    { slotId: 'lab2_m4', mapId: 'lab2', label: '2실 하단 우 슬롯' }
  ];

  const WORKBENCH_SLOTS = [
    { slotId: 'workbench_1b', mapId: 'lab', name: '1실 추가 실험대 #1', label: '1실 중앙 실험대' },
    { slotId: 'workbench_1c', mapId: 'lab', name: '1실 추가 실험대 #2', label: '1실 하단 실험대' },
    { slotId: 'workbench_2b', mapId: 'lab2', name: '2실 추가 실험대 #1', label: '2실 중앙 실험대' },
    { slotId: 'workbench_2c', mapId: 'lab2', name: '2실 추가 실험대 #2', label: '2실 하단 실험대' }
  ];

  const ROOM_SPAWNS = {
    office: { x: 5, y: 4, dir: 'down' },
    lab: { x: 2, y: 2, dir: 'down' },
    lab2: { x: 2, y: 2, dir: 'down' },
    utility: { x: 2, y: 2, dir: 'down' }
  };

  const MAPS = {
    office: {
      id: 'office',
      name: '사무실 (국과수 신설 분소)',
      tiles: (function () {
        const g = createBaseGrid(COLS, ROWS, [2, 3, 6, 7], [{ x: 8, y: 0 }]);
        g[ROWS - 1][5] = 'door'; // 하단 현관문 (장식/경찰 입장)
        return g;
      })(),
      objects: [
        { id: 'tv', kind: 'tv', x: 1, y: 1, w: 2, h: 1, label: 'TV 모니터', interact: 'tv' },
        { id: 'pc', kind: 'pc', x: 4, y: 1, w: 2, h: 1, label: '감정관 PC (AI·NFIS·구매)', interact: 'pc' },
        { id: 'bookshelf', kind: 'bookshelf', x: 6, y: 1, w: 1, h: 1, label: '약독물 참고서적', interact: 'bookshelf' },
        { id: 'honor_board', kind: 'honor_board', x: 7, y: 1, w: 1, h: 1, label: '명예의 벽', interact: 'honor_board' },
        { id: 'sofa', kind: 'sofa', x: 1, y: 4, w: 2, h: 1, label: '소파', interact: 'sofa' },
        { id: 'meeting_table', kind: 'meeting_table', x: 4, y: 6, w: 3, h: 2, label: '회의 테이블 / 증거물', interact: 'meeting_table' },
        { id: 'plant_1', kind: 'plant', x: 1, y: 10, w: 1, h: 1, label: '관엽식물', interact: 'plant' },
        { id: 'plant_2', kind: 'plant', x: 8, y: 10, w: 1, h: 1, label: '화분', interact: 'plant' }
      ],
      portals: [
        { x: 8, y: 0, targetMap: 'lab', spawnX: 1, spawnY: 1, spawnDir: 'down', label: '제1실험실로 이동' }
      ],
      labels: [
        { x: 8, y: 0, text: '1실험실 ▶' },
        { x: 5, y: 11, text: '현관' }
      ]
    },

    lab: {
      id: 'lab',
      name: '제1실험실 (약독물)',
      tiles: createBaseGrid(COLS, ROWS, [3, 4, 6, 7], [{ x: 1, y: 0 }, { x: 8, y: 0 }]),
      objects: [
        { id: 'slot_centrifuge', kind: 'slot_centrifuge', x: 4, y: 2, w: 1, h: 1, label: '원심분리기 구역', interact: 'equip_centrifuge' },
        { id: 'slot_nitrogen', kind: 'slot_nitrogen', x: 6, y: 2, w: 1, h: 1, label: '질소농축기 구역', interact: 'equip_nitrogen' },
        { id: 'fridge_1', kind: 'fridge_unit', x: 8, y: 2, w: 1, h: 1, label: '증거물 냉장고', interact: 'fridge' },
        { id: 'slot_gcms', kind: 'machine_slot', machineSlot: 'lab_m1', x: 7, y: 4, w: 2, h: 1, label: '분석 장비 슬롯 #1', interact: 'machine' },
        { id: 'workbench', kind: 'workbench', x: 1, y: 5, w: 2, h: 1, label: '전처리 실험대 #1', interact: 'workbench' },
        { id: 'workbench_1b', kind: 'workbench_slot', workbenchSlot: 'workbench_1b', x: 4, y: 5, w: 2, h: 1, label: '1실 실험대 추가 슬롯', interact: 'workbench_slot' },
        { id: 'slot_autospe', kind: 'slot_autospe', x: 1, y: 8, w: 1, h: 1, label: '자동전처리장비 구역', interact: 'equip_autospe' },
        { id: 'slot_lab1_m2', kind: 'machine_slot', machineSlot: 'lab_m2', x: 4, y: 8, w: 2, h: 1, label: '분석 장비 슬롯 #2', interact: 'machine' },
        { id: 'slot_lab1_m3', kind: 'machine_slot', machineSlot: 'lab_m3', x: 7, y: 8, w: 2, h: 1, label: '분석 장비 슬롯 #3', interact: 'machine' },
        { id: 'power_panel_1', kind: 'power_panel', x: 2, y: 10, w: 1, h: 1, label: '실험실 분전반', interact: 'power' },
        { id: 'workbench_1c', kind: 'workbench_slot', workbenchSlot: 'workbench_1c', x: 4, y: 10, w: 2, h: 1, label: '1실 실험대 추가 슬롯', interact: 'workbench_slot' }
      ],
      portals: [
        { x: 1, y: 0, targetMap: 'office', spawnX: 8, spawnY: 1, spawnDir: 'down', label: '사무실로 이동' },
        { x: 8, y: 0, targetMap: 'lab2', spawnX: 1, spawnY: 1, spawnDir: 'down', reqRoom: 'lab2', label: '제2실험실로 이동' }
      ],
      labels: [
        { x: 1, y: 0, text: '◀ 사무실' },
        { x: 8, y: 0, text: '2실험실 ▶' }
      ]
    },

    lab2: {
      id: 'lab2',
      name: '제2실험실 (확장동)',
      tiles: createBaseGrid(COLS, ROWS, [3, 4, 6, 7], [{ x: 1, y: 0 }]),
      objects: [
        { id: 'slot_lab2_m1', kind: 'machine_slot', machineSlot: 'lab2_m1', x: 4, y: 2, w: 2, h: 1, label: '2실 장비 슬롯 #1', interact: 'machine' },
        { id: 'slot_lab2_m2', kind: 'machine_slot', machineSlot: 'lab2_m2', x: 7, y: 2, w: 2, h: 1, label: '2실 장비 슬롯 #2', interact: 'machine' },
        { id: 'workbench_2', kind: 'workbench', x: 1, y: 5, w: 2, h: 1, label: '전처리 실험대 #2', interact: 'workbench' },
        { id: 'workbench_2b', kind: 'workbench_slot', workbenchSlot: 'workbench_2b', x: 4, y: 5, w: 2, h: 1, label: '2실 실험대 추가 슬롯', interact: 'workbench_slot' },
        { id: 'slot_lab2_m3', kind: 'machine_slot', machineSlot: 'lab2_m3', x: 4, y: 7, w: 2, h: 1, label: '2실 장비 슬롯 #3', interact: 'machine' },
        { id: 'slot_lab2_m4', kind: 'machine_slot', machineSlot: 'lab2_m4', x: 7, y: 7, w: 2, h: 1, label: '2실 장비 슬롯 #4', interact: 'machine' },
        { id: 'fridge_2', kind: 'fridge_unit', x: 1, y: 9, w: 1, h: 1, label: '보조 냉장고', interact: 'fridge' },
        { id: 'workbench_2c', kind: 'workbench_slot', workbenchSlot: 'workbench_2c', x: 4, y: 10, w: 2, h: 1, label: '2실 실험대 추가 슬롯', interact: 'workbench_slot' }
      ],
      portals: [
        { x: 1, y: 0, targetMap: 'lab', spawnX: 8, spawnY: 1, spawnDir: 'down', label: '제1실험실로 이동' }
      ],
      labels: [
        { x: 1, y: 0, text: '◀ 1실험실' }
      ]
    },

    utility: {
      id: 'utility',
      name: '설비·보관동',
      tiles: createBaseGrid(COLS, ROWS, [4, 5], [{ x: 1, y: 0 }]),
      objects: [
        { id: 'power_ups', kind: 'power_ups', x: 3, y: 2, w: 2, h: 1, label: '실험실 UPS 설비', interact: 'power' },
        { id: 'power_transformer', kind: 'power_transformer', x: 6, y: 2, w: 2, h: 1, label: '전용 변압기 구역', interact: 'power' },
        { id: 'fridge_walkin_1', kind: 'fridge_walkin', x: 2, y: 5, w: 2, h: 2, label: '대형 워크인 냉장실 A', interact: 'fridge' },
        { id: 'fridge_walkin_2', kind: 'fridge_walkin', x: 6, y: 5, w: 2, h: 2, label: '대형 워크인 냉장실 B', interact: 'fridge' },
        { id: 'clean_station', kind: 'clean_station', x: 4, y: 9, w: 2, h: 1, label: '소모품·유지보수 스테이션', interact: 'clean_station' }
      ],
      portals: [
        { x: 1, y: 0, targetMap: 'office', spawnX: 8, spawnY: 1, spawnDir: 'down', label: '사무실로 이동' }
      ],
      labels: [
        { x: 1, y: 0, text: '◀ 사무실' }
      ]
    }
  };

  function isBlocked(mapId, tx, ty, state) {
    const map = MAPS[mapId];
    if (!map) return true;
    if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true;

    const tile = map.tiles[ty][tx];
    if (tile === 'wall' || tile === 'window') return true;
    if (tile === 'door') {
      const portal = map.portals.find((p) => p.x === tx && p.y === ty);
      if (!portal) return true;
      if (portal.reqRoom && (!state || !state.roomsUnlocked || !state.roomsUnlocked.includes(portal.reqRoom))) {
        return true;
      }
    }

    for (const obj of map.objects) {
      if (obj.kind === 'workbench_slot' && (!state || state.mode !== 'rush')) continue;
      if (tx >= obj.x && tx < obj.x + obj.w && ty >= obj.y && ty < obj.y + obj.h) {
        return true;
      }
    }

    if (mapId === 'office' && state && state.police && state.police.visible) {
      if (Math.round(state.police.x) === tx && Math.round(state.police.y) === ty) {
        return true;
      }
    }

    return false;
  }

  function findInteractiveTarget(mapId, px, py, dir, state) {
    const map = MAPS[mapId];
    if (!map) return null;

    const deltas = {
      up: { dx: 0, dy: -1 },
      down: { dx: 0, dy: 1 },
      left: { dx: -1, dy: 0 },
      right: { dx: 1, dy: 0 }
    };
    const d = deltas[dir] || deltas.down;
    const fx = Math.round(px) + d.dx;
    const fy = Math.round(py) + d.dy;

    // 1. 경찰 NPC 체크
    if (mapId === 'office' && state && state.police && state.police.visible) {
      const polX = Math.round(state.police.x);
      const polY = Math.round(state.police.y);
      if (polX === fx && polY === fy) {
        return { type: 'npc', id: 'police', label: '경찰관과 대화' };
      }
    }

    const resolveObjLabel = (obj) =>
      obj.kind === 'workbench_slot' && state && state.workbenches && state.workbenches[obj.workbenchSlot]
        ? state.workbenches[obj.workbenchSlot].name
        : obj.label;

    // 2. 바라보는 방향의 오브젝트 우선
    for (const obj of map.objects) {
      if (obj.kind === 'workbench_slot' && (!state || state.mode !== 'rush')) continue;
      if (fx >= obj.x && fx < obj.x + obj.w && fy >= obj.y && fy < obj.y + obj.h) {
        return { type: 'object', obj, label: resolveObjLabel(obj) };
      }
    }

    // 3. 인접한(맨해튼 거리 1) 오브젝트 또는 NPC 보조 탐색
    for (const obj of map.objects) {
      if (obj.kind === 'workbench_slot' && (!state || state.mode !== 'rush')) continue;
      for (let ox = obj.x; ox < obj.x + obj.w; ox++) {
        for (let oy = obj.y; oy < obj.y + obj.h; oy++) {
          if (Math.abs(ox - Math.round(px)) + Math.abs(oy - Math.round(py)) === 1) {
            return { type: 'object', obj, label: resolveObjLabel(obj) };
          }
        }
      }
    }

    if (mapId === 'office' && state && state.police && state.police.visible) {
      const polX = Math.round(state.police.x);
      const polY = Math.round(state.police.y);
      if (Math.abs(polX - Math.round(px)) + Math.abs(polY - Math.round(py)) === 1) {
        return { type: 'npc', id: 'police', label: '경찰관과 대화' };
      }
    }

    return null;
  }

  window.NFS.maps = {
    TILE_SIZE,
    COLS,
    ROWS,
    MACHINE_SLOTS,
    WORKBENCH_SLOTS,
    ROOM_SPAWNS,
    MAPS,
    isBlocked,
    findInteractiveTarget
  };
})();
