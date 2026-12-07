(function () {
  window.NFS = window.NFS || {};

  // 픽셀 단위 사각형 헬퍼
  function px(ctx, x, y, w, h, color, scale = 3) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x * scale), Math.floor(y * scale), Math.ceil(w * scale), Math.ceil(h * scale));
  }

  // 2등신(16x20 기준, 48x60 픽셀 출력) 캐릭터 스프라이트 그리기
  function drawChibiCharacter(ctx, ox, oy, role, dir, stepFrame, scale = 3) {
    ctx.save();
    ctx.translate(ox, oy);

    const bob = stepFrame % 2 === 1 ? -0.6 : 0;
    const legShift = stepFrame === 1 ? 1 : stepFrame === 3 ? -1 : 0;

    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(8 * scale, 18.2 * scale, 5.4 * scale, 2.1 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    const isPolice = role === 'police';
    const hairColor = isPolice ? '#1e293b' : '#26212c';
    const hairHi = isPolice ? '#334155' : '#433852';
    const skin = '#ffd6b0';
    const skinShade = '#f2b88d';
    const coat = isPolice ? '#1e3a8a' : '#f8fafc';
    const coatShade = isPolice ? '#172554' : '#cbd5e1';
    const innerShirt = isPolice ? '#38bdf8' : '#2563eb';
    const pants = isPolice ? '#0f172a' : '#334155';

    // 다리
    px(ctx, 5, 15 + (legShift > 0 ? -0.5 : 0), 2.5, 3.2, pants, scale);
    px(ctx, 8.5, 15 + (legShift < 0 ? -0.5 : 0), 2.5, 3.2, pants, scale);
    // 신발 + 하이라이트
    px(ctx, 4.8, 17.5, 2.8, 1.3, '#0f172a', scale);
    px(ctx, 8.4, 17.5, 2.8, 1.3, '#0f172a', scale);
    px(ctx, 5.2, 17.6, 1.2, 0.5, '#475569', scale);
    px(ctx, 8.8, 17.6, 1.2, 0.5, '#475569', scale);

    // 몸통 (가운/제복 + 라펠 음영)
    px(ctx, 4, 10 + bob, 8, 5.5, coat, scale);
    px(ctx, 4, 14.2 + bob, 8, 1.3, coatShade, scale);
    if (dir === 'down') {
      px(ctx, 6.8, 10.2 + bob, 2.4, 3.8, innerShirt, scale);
      if (isPolice) {
        px(ctx, 7.5, 11 + bob, 1, 1, '#facc15', scale);
      } else {
        px(ctx, 6.3, 10.2 + bob, 0.6, 3.0, coatShade, scale);
        px(ctx, 9.1, 10.2 + bob, 0.6, 3.0, coatShade, scale);
        px(ctx, 9.6, 12.2 + bob, 1.6, 1.2, '#38bdf8', scale); // 감정관 ID 카드
      }
    }

    // 팔
    const armSwing = stepFrame === 1 ? 0.7 : stepFrame === 3 ? -0.7 : 0;
    if (dir === 'left' || dir === 'right') {
      px(ctx, 6.5, 10.5 + bob + armSwing * 0.4, 3, 4.2, coatShade, scale);
      px(ctx, 6.8, 14.2 + bob + armSwing * 0.4, 2.2, 1.3, skin, scale);
    } else {
      px(ctx, 2.8, 10.4 + bob + armSwing * 0.4, 1.5, 3.8, coat, scale);
      px(ctx, 11.7, 10.4 + bob - armSwing * 0.4, 1.5, 3.8, coat, scale);
      px(ctx, 2.8, 13.8 + bob + armSwing * 0.4, 1.4, 1.2, skin, scale);
      px(ctx, 11.8, 13.8 + bob - armSwing * 0.4, 1.4, 1.2, skin, scale);
    }

    // 큰 2등신 머리
    px(ctx, 3, 2 + bob, 10, 8.2, skin, scale);
    px(ctx, 3, 9.2 + bob, 10, 1, skinShade, scale);

    // 머리카락 / 모자
    if (isPolice) {
      px(ctx, 2.5, 0.8 + bob, 11, 3.2, '#1e3a8a', scale);
      px(ctx, 2.5, 3.3 + bob, 11, 1, '#0f172a', scale);
      px(ctx, 7.2, 1.6 + bob, 1.6, 1.3, '#facc15', scale);
      if (dir === 'up') {
        px(ctx, 3, 3.8 + bob, 10, 6.2, hairColor, scale);
      }
    } else {
      px(ctx, 2.6, 1.2 + bob, 10.8, 3, hairColor, scale);
      px(ctx, 4.2, 1.5 + bob, 5.5, 0.8, hairHi, scale); // 헤어 하이라이트
      if (dir === 'up') {
        px(ctx, 2.8, 2 + bob, 10.4, 8, hairColor, scale);
      } else if (dir === 'left') {
        px(ctx, 6.5, 2 + bob, 6.5, 7.5, hairColor, scale);
      } else if (dir === 'right') {
        px(ctx, 3, 2 + bob, 6.5, 7.5, hairColor, scale);
      } else {
        px(ctx, 3, 3.8 + bob, 1.6, 2.4, hairColor, scale);
        px(ctx, 11.4, 3.8 + bob, 1.6, 2.4, hairColor, scale);
        px(ctx, 6.5, 3.5 + bob, 2.2, 1.2, hairColor, scale);
      }
    }

    // 얼굴 디테일
    if (dir === 'down') {
      px(ctx, 4.8, 5.8 + bob, 1.3, 1.8, '#0f172a', scale);
      px(ctx, 9.9, 5.8 + bob, 1.3, 1.8, '#0f172a', scale);
      px(ctx, 5.0, 5.9 + bob, 0.5, 0.5, '#ffffff', scale); // 눈동자 광택
      px(ctx, 10.1, 5.9 + bob, 0.5, 0.5, '#ffffff', scale);
      if (!isPolice) {
        px(ctx, 4.2, 5.4 + bob, 2.5, 0.4, '#475569', scale);
        px(ctx, 9.3, 5.4 + bob, 2.5, 0.4, '#475569', scale);
        px(ctx, 6.7, 6.0 + bob, 2.6, 0.4, '#475569', scale);
      }
      px(ctx, 7.2, 8.2 + bob, 1.6, 0.6, '#b45309', scale);
    } else if (dir === 'left') {
      px(ctx, 4.2, 5.8 + bob, 1.3, 1.8, '#0f172a', scale);
      if (!isPolice) px(ctx, 3.5, 5.4 + bob, 2.4, 0.4, '#475569', scale);
    } else if (dir === 'right') {
      px(ctx, 10.5, 5.8 + bob, 1.3, 1.8, '#0f172a', scale);
      if (!isPolice) px(ctx, 10.1, 5.4 + bob, 2.4, 0.4, '#475569', scale);
    }

    ctx.restore();
  }

  // 대화창 초상화 그리기 (64x64)
  function drawPortrait(canvas, speakerKey) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const bgMap = {
      kim: '#1e3a5f',
      police: '#172554',
      tv: '#450a0a',
      ai: '#312e81',
      narrator: '#1e293b'
    };
    ctx.fillStyle = bgMap[speakerKey] || '#1e293b';
    ctx.fillRect(0, 0, 64, 64);

    if (speakerKey === 'kim' || speakerKey === 'police') {
      drawChibiCharacter(ctx, 8, 6, speakerKey, 'down', 0, 3);
    } else if (speakerKey === 'tv') {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(8, 12, 48, 36);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NEWS', 32, 30);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('속보', 32, 43);
    } else if (speakerKey === 'ai') {
      ctx.fillStyle = '#60a5fa';
      ctx.beginPath();
      ctx.arc(32, 32, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AI', 32, 38);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚖', 32, 40);
    }
  }

  // 타일 그리기 (48x48 단위) — 사무실 / 실험실 1·2 / 설비동 테마
  function drawTile(ctx, col, row, tileType, mapId, tick) {
    const T = 48;
    const x = col * T;
    const y = row * T;

    if (tileType === 'wall') {
      if (mapId === 'office') {
        ctx.fillStyle = '#2d3b52';
        ctx.fillRect(x, y, T, T);
        ctx.fillStyle = '#3b4d6b';
        ctx.fillRect(x, y + 6, T, T - 18);
        ctx.fillStyle = '#475569';
        ctx.fillRect(x, y + T - 12, T, 10);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x, y + T - 2, T, 2);
      } else if (mapId === 'utility') {
        ctx.fillStyle = '#475569';
        ctx.fillRect(x, y, T, T);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 2, y + 4, T - 4, T - 16);
        // 노랑·검정 안전 띠
        ctx.fillStyle = col % 2 === 0 ? '#facc15' : '#1e293b';
        ctx.fillRect(x, y + T - 10, T / 2, 6);
        ctx.fillStyle = col % 2 === 0 ? '#1e293b' : '#facc15';
        ctx.fillRect(x + T / 2, y + T - 10, T / 2, 6);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x, y + T - 2, T, 2);
      } else {
        // 제1/제2실험실 클린룸 벽
        ctx.fillStyle = mapId === 'lab2' ? '#bfdbfe' : '#cbd5e1';
        ctx.fillRect(x, y, T, T);
        ctx.fillStyle = mapId === 'lab2' ? '#6366f1' : '#0ea5e9';
        ctx.fillRect(x, y + T - 13, T, 4);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x, y + T - 3, T, 3);
      }
      return;
    }

    if (tileType === 'window') {
      drawTile(ctx, col, row, 'wall', mapId, tick);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(x + 6, y + 6, T - 12, T - 18);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x + 9, y + 9, 10, 14);
      ctx.fillRect(x + 22, y + 13, 8, 12);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 6, y + 6, T - 12, T - 18);
      return;
    }

    if (tileType === 'door') {
      drawTile(ctx, col, row, 'floor', mapId, tick);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(x + 6, y + 2, T - 12, T - 4);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(x + 10, y + 6, T - 20, T - 12);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(x + 14, y + 10, T - 28, 12);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x + T - 15, y + 24, 4, 4);
      return;
    }

    // 바닥 타일
    if (mapId === 'office') {
      ctx.fillStyle = (col + row) % 2 === 0 ? '#a57046' : '#98643b';
      ctx.fillRect(x, y, T, T);
      // 원목 마루 결 디테일
      ctx.fillStyle = 'rgba(255, 224, 185, 0.08)';
      ctx.fillRect(x + 4, y + 8, T - 8, 2);
      ctx.fillRect(x + 8, y + 32, T - 16, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y + 23, T, 1);
      ctx.fillRect(x, y + 47, T, 1);
      // 창가 햇빛 은은한 채광
      if (row === 1 && (col === 2 || col === 3 || col === 6 || col === 7)) {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
        ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
      }
    } else if (mapId === 'utility') {
      ctx.fillStyle = (col + row) % 2 === 0 ? '#475569' : '#3e4c5e';
      ctx.fillRect(x, y, T, T);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.fillRect(x + 6, y + 6, 4, 4);
      ctx.fillRect(x + T - 10, y + T - 10, 4, 4);
    } else {
      // 클린룸 바닥 타일 (lab / lab2)
      const c1 = mapId === 'lab2' ? '#dbeafe' : '#e2e8f0';
      const c2 = mapId === 'lab2' ? '#cfdef7' : '#d5dee8';
      ctx.fillStyle = (col + row) % 2 === 0 ? c1 : c2;
      ctx.fillRect(x, y, T, T);
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 2, y + 2, T - 4, 2);
    }
  }

  // 터치 이동 경로 오버레이
  function drawPathOverlay(ctx, path, tileSize, tick) {
    if (!path || path.length === 0) return;
    ctx.save();
    for (let i = 0; i < path.length; i++) {
      const step = path[i];
      const cx = step.x * tileSize + tileSize / 2;
      const cy = step.y * tileSize + tileSize / 2;
      if (i === path.length - 1) {
        const r = 8 + Math.sin(tick * 0.25) * 2.5;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.fillRect(cx - 3, cy - 3, 6, 6);
      }
    }
    ctx.restore();
  }

  function drawAnalyzerBody(ctx, x, y, w, h, typeId, status, contaminated, tick) {
    const isFault = status === 'fault';
    const isRunning = status === 'running';
    const isRepairing = status === 'repairing';

    // 공통 실험 벤치 베이스
    ctx.fillStyle = '#475569';
    ctx.fillRect(x + 3, y + 16, w - 6, h - 18);
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 3, y + h - 5, w - 6, 3);

    if (typeId === 'gcms') {
      // GC 오븐
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(x + 7, y + 6, 30, 28);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x + 11, y + 10, 22, 12);
      const ledColor = isFault
        ? Math.floor(tick / 8) % 2 === 0 ? '#ef4444' : '#7f1d1d'
        : isRepairing
        ? Math.floor(tick / 10) % 2 === 0 ? '#38bdf8' : '#facc15'
        : contaminated
        ? '#f97316'
        : isRunning && Math.floor(tick / 6) % 2 === 0
        ? '#4ade80'
        : '#22c55e';
      ctx.fillStyle = ledColor;
      ctx.fillRect(x + 13, y + 26, 7, 4);
      // MS 검출기
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x + 39, y + 10, 24, 24);
      ctx.fillStyle = isFault ? '#ef4444' : isRepairing ? '#facc15' : '#0ea5e9';
      ctx.fillRect(x + 43, y + 14, 16, 8);
      // 워크스테이션 모니터
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 66, y + 4, 22, 20);
      ctx.fillStyle = isFault ? '#ef4444' : isRepairing ? '#facc15' : isRunning ? '#38bdf8' : '#10b981';
      ctx.fillRect(x + 69, y + 7, 16, 12);
    } else if (typeId === 'lcms') {
      // LC-MS/MS 트윈 타워 + 용매병
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x + 6, y + 6, 26, 28);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x + 9, y + 1, 7, 5);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x + 18, y + 1, 7, 5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x + 10, y + 11, 18, 9);
      // 텐덤 MS 챔버
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x + 34, y + 8, 30, 26);
      ctx.fillStyle = isFault ? '#ef4444' : isRepairing ? '#facc15' : '#6366f1';
      ctx.fillRect(x + 38, y + 12, 22, 10);
      ctx.fillStyle = isFault
        ? '#ef4444'
        : isRepairing
        ? Math.floor(tick / 10) % 2 === 0 ? '#facc15' : '#38bdf8'
        : isRunning && Math.floor(tick / 6) % 2 === 0
        ? '#4ade80'
        : '#38bdf8';
      ctx.fillRect(x + 38, y + 25, 8, 4);
      // 모니터
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 67, y + 4, 22, 20);
      ctx.fillStyle = isFault ? '#ef4444' : isRepairing ? '#facc15' : isRunning ? '#38bdf8' : '#818cf8';
      ctx.fillRect(x + 70, y + 7, 16, 12);
    } else if (typeId === 'ic') {
      // IC 이온크로마토그래프
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x + 8, y + 7, 42, 27);
      // 상단 용리액 보틀
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(x + 12, y + 1, 8, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x + 23, y + 1, 8, 6);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 14, y + 12, 28, 10);
      ctx.fillStyle = isFault
        ? '#ef4444'
        : isRepairing
        ? Math.floor(tick / 10) % 2 === 0 ? '#facc15' : '#38bdf8'
        : isRunning && Math.floor(tick / 6) % 2 === 0
        ? '#4ade80'
        : '#22d3ee';
      ctx.fillRect(x + 17, y + 15, 22, 4);
      // 전도도 검출기 & 모니터
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x + 54, y + 10, 32, 24);
      ctx.fillStyle = isFault ? '#ef4444' : isRepairing ? '#facc15' : isRunning ? '#38bdf8' : '#06b6d4';
      ctx.fillRect(x + 58, y + 13, 24, 10);
    }

    // 상태별 오버레이 (실시간 진행바 / '!' 회수 / 고장 / 수리중)
    if (isFault) {
      ctx.strokeStyle = Math.floor(tick / 8) % 2 === 0 ? '#ef4444' : '#fca5a5';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(x + w / 2 - 22, y - 6, 44, 15);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔧 고장', x + w / 2, y + 5);
    } else if (isRepairing) {
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(x + w / 2 - 24, y - 6, 48, 15);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('📞 수리중', x + w / 2, y + 5);
    }
  }

  function drawPickupBadge(ctx, x, y, w, tick) {
    const bounce = Math.sin(tick * 0.22) * 3;
    const cx = x + w / 2;
    const by = y - 10 + bounce;
    ctx.save();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, by, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', cx, by + 4.5);
    ctx.restore();
  }

  // 오브젝트(가구 & 장비) 그리기
  function drawMapObject(ctx, obj, state, tick) {
    const T = 48;
    const x = obj.x * T;
    const y = obj.y * T;
    const w = (obj.w || 1) * T;
    const h = (obj.h || 1) * T;

    switch (obj.kind) {
      case 'tv': {
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 4, y + 18, w - 8, h - 20);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 8, y + 4, w - 16, 26);

        if (state.tvMode === 'news') {
          const flash = Math.floor(tick / 18) % 2 === 0;
          ctx.fillStyle = flash ? '#dc2626' : '#1d4ed8';
          ctx.fillRect(x + 11, y + 7, w - 22, 20);
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('속보:니코틴', x + w / 2, y + 20);
        } else {
          ctx.fillStyle = '#16a34a';
          ctx.fillRect(x + 11, y + 7, w - 22, 20);
          ctx.strokeStyle = '#bbf7d0';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 13, y + 9, w - 26, 16);
          const ballX = x + 22 + Math.sin(tick * 0.08) * 14;
          const ballY = y + 17 + Math.cos(tick * 0.11) * 4;
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(x + 18, y + 13, 4, 6);
          ctx.fillStyle = '#3b82f6';
          ctx.fillRect(x + w - 24, y + 14, 4, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(ballX, ballY, 3, 3);
        }
        break;
      }

      case 'pc': {
        ctx.fillStyle = '#7c4a24';
        ctx.fillRect(x + 4, y + 14, w - 8, h - 16);
        ctx.fillStyle = '#5c3416';
        ctx.fillRect(x + 4, y + h - 8, w - 8, 6);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x + 16, y + 2, 34, 24);
        ctx.fillStyle = Math.floor(tick / 25) % 2 === 0 ? '#0ea5e9' : '#38bdf8';
        ctx.fillRect(x + 19, y + 5, 28, 16);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(x + 22, y + 8, 12, 3);
        ctx.fillRect(x + 22, y + 13, 18, 2);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x + 20, y + 30, 24, 6);
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 24, y + h - 2, 18, 8);
        break;
      }

      case 'meeting_table': {
        ctx.fillStyle = '#6d4020';
        ctx.fillRect(x + 4, y + 6, w - 8, h - 12);
        ctx.fillStyle = '#8b542c';
        ctx.fillRect(x + 8, y + 10, w - 16, h - 22);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x + 16, y + 18, 20, 16);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x + 19, y + 22, 14, 2);
        ctx.fillRect(x + 19, y + 26, 10, 2);
        if (state.evidenceDelivered) {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(x + w - 38, y + 18, 22, 16);
          ctx.fillStyle = '#fef3c7';
          ctx.fillRect(x + w - 34, y + 21, 14, 10);
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(x + w - 30, y + 23, 6, 6);
        }
        break;
      }

      case 'sofa': {
        ctx.fillStyle = '#1e40af';
        ctx.fillRect(x + 4, y + 6, w - 8, h - 10);
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(x + 8, y + 14, w - 16, h - 20);
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(x + 4, y + 6, w - 8, 10);
        break;
      }

      case 'plant': {
        ctx.fillStyle = '#9a3412';
        ctx.fillRect(x + 14, y + 26, 20, 16);
        ctx.fillStyle = '#15803d';
        ctx.fillRect(x + 10, y + 10, 28, 18);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(x + 14, y + 4, 20, 14);
        break;
      }

      case 'bookshelf': {
        ctx.fillStyle = '#5c3416';
        ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = '#7c4a24';
        ctx.fillRect(x + 5, y + 6, w - 10, 14);
        ctx.fillRect(x + 5, y + 24, w - 10, 14);
        const colors = ['#ef4444', '#3b82f6', '#eab308', '#22c55e'];
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = colors[i];
          ctx.fillRect(x + 7 + i * 9, y + 8, 6, 12);
          ctx.fillStyle = colors[(i + 2) % 4];
          ctx.fillRect(x + 7 + i * 9, y + 26, 6, 12);
        }
        break;
      }

      case 'workbench': {
        drawWorkbenchBody(ctx, x, y, w, h, obj.id, state, tick);
        break;
      }

      case 'workbench_slot': {
        if (state.mode !== 'rush') break;
        const wb = state.workbenches && state.workbenches[obj.workbenchSlot];
        if (wb) {
          drawWorkbenchBody(ctx, x, y, w, h, obj.workbenchSlot, state, tick);
        } else {
          drawEmptySlot(ctx, x, y, w, h, '실험대 슬롯');
        }
        break;
      }

      case 'machine_slot': {
        const machine =
          state.mode === 'rush' && state.machines
            ? state.machines.find((m) => m.slotId === obj.machineSlot)
            : obj.machineSlot === 'lab_m1' && state.owned.includes('gcms')
            ? { typeId: 'gcms', status: 'idle', contaminated: state.gcmsContaminated }
            : null;

        if (machine) {
          drawAnalyzerBody(ctx, x, y, w, h, machine.typeId, machine.status, machine.contaminated, tick);
          const lv = machine.level || 1;
          if (lv > 1) {
            ctx.fillStyle = lv >= 5 ? '#78350f' : '#0f172a';
            ctx.fillRect(x + w - 18, y + 2, 16, 10);
            ctx.fillStyle = lv >= 5 ? '#fde047' : '#38bdf8';
            ctx.font = 'bold 8px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`L${lv}`, x + w - 10, y + 10);
            ctx.textAlign = 'left';
          }
          if (
            machine.totalSec > 0 &&
            (machine.status === 'running' ||
              ((machine.status === 'fault' || machine.status === 'repairing') && machine.elapsedSec > 0))
          ) {
            const pct = Math.min(1, machine.elapsedSec / machine.totalSec);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(x + 6, y + h - 8, w - 12, 6);
            ctx.fillStyle =
              machine.status === 'fault' ? '#ef4444' : machine.status === 'repairing' ? '#38bdf8' : '#4ade80';
            ctx.fillRect(x + 7, y + h - 7, Math.floor((w - 14) * pct), 4);
          } else if (machine.status === 'ready_pickup') {
            drawPickupBadge(ctx, x, y, w, tick);
          }
        } else {
          drawEmptySlot(ctx, x, y, w, h, obj.machineSlot === 'lab_m1' ? 'GC-MS/장비' : '장비 슬롯');
        }
        break;
      }

      case 'honor_board': {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x + 4, y + 4, w - 8, h - 10);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(x + 7, y + 7, w - 14, h - 16);

        if (state.flags && state.flags.quest1Done) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(x + 10, y + 10, 12, 14);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(x + 12, y + 12, 8, 3);
        }
        if (state.flags && state.flags.quest2Done) {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(x + 25, y + 10, 13, 14);
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(x + 27, y + 12, 9, 3);
        }
        if (state.flags && state.flags.quest3Done) {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(x + 16, y + 25, 16, 10);
        }
        if (!state.flags || (!state.flags.quest1Done && !state.flags.quest2Done && !state.flags.quest3Done)) {
          ctx.fillStyle = 'rgba(254, 243, 199, 0.55)';
          ctx.font = 'bold 8px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('기록보드', x + w / 2, y + 24);
        }
        break;
      }

      case 'slot_centrifuge': {
        if (state.owned.includes('centrifuge')) {
          ctx.fillStyle = '#64748b';
          ctx.fillRect(x + 4, y + 14, w - 8, h - 16);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(x + 10, y + 6, w - 20, 24);
          ctx.fillStyle = '#3b82f6';
          ctx.fillRect(x + 14, y + 10, w - 28, 6);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x + 16, y + 20, 16, 6);
        } else {
          drawEmptySlot(ctx, x, y, w, h, '원심');
        }
        break;
      }

      case 'slot_nitrogen': {
        if (state.owned.includes('nitrogen_evap')) {
          ctx.fillStyle = '#64748b';
          ctx.fillRect(x + 4, y + 14, w - 8, h - 16);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(x + 12, y + 4, w - 24, 26);
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(x + 16, y + 10, 4, 14);
          ctx.fillRect(x + 24, y + 10, 4, 14);
          ctx.fillRect(x + 32, y + 10, 4, 14);
        } else {
          drawEmptySlot(ctx, x, y, w, h, '질소');
        }
        break;
      }

      case 'slot_autospe': {
        if (state.owned.includes('auto_spe')) {
          ctx.fillStyle = '#64748b';
          ctx.fillRect(x + 4, y + 14, w - 8, h - 16);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(x + 8, y + 4, w - 16, 28);
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(x + 12, y + 8, w - 24, 8);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x + 14, y + 20, 20, 8);
        } else {
          drawEmptySlot(ctx, x, y, w, h, 'AutoSPE');
        }
        break;
      }

      case 'fridge_unit': {
        const ratio = state.fridgeMax ? (state.fridgeUsed || 0) / state.fridgeMax : 0;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(x + 8, y + 4, w - 16, h - 6);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x + 11, y + 7, w - 22, 16);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x + 11, y + 25, w - 22, 14);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x + w - 16, y + 12, 3, 6);
        ctx.fillRect(x + w - 16, y + 28, 3, 6);
        ctx.fillStyle = ratio >= 1 ? '#ef4444' : ratio >= 0.8 ? '#facc15' : '#22c55e';
        ctx.fillRect(x + 13, y + 9, 6, 3);
        break;
      }

      case 'fridge_walkin': {
        const ratio = state.fridgeMax ? (state.fridgeUsed || 0) / state.fridgeMax : 0;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x + 6, y + 6, w - 12, h - 10);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + 12, y + 12, w - 24, h - 18);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(x + 22, y + 18, w - 44, h - 26);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(x + w - 30, y + h / 2, 4, 12);
        ctx.fillStyle = ratio >= 1 ? '#ef4444' : '#38bdf8';
        ctx.fillRect(x + 16, y + 10, 14, 4);
        break;
      }

      case 'power_panel':
      case 'power_ups':
      case 'power_transformer': {
        ctx.fillStyle = obj.kind === 'power_transformer' ? '#475569' : '#334155';
        ctx.fillRect(x + 6, y + 6, w - 12, h - 10);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 10, y + 10, w - 20, 16);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + w / 2 - 4, y + 12, 8, 12);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(x + 12, y + h - 12, 8, 4);
        break;
      }

      case 'clean_station': {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 6, y + 10, w - 12, h - 14);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x + 10, y + 14, w - 20, h - 22);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x + 16, y + 18, 20, 12);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + 48, y + 20, 24, 8);
        break;
      }
    }
  }

  function drawWorkbenchBody(ctx, x, y, w, h, workbenchId, state, tick) {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 4, y + 6, w - 8, h - 10);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x + 8, y + 10, w - 16, h - 22);

    const hasBasic = state.owned.includes('basic_reagent') && state.owned.includes('basic_supply');
    const hasAdv = state.owned.includes('adv_reagent') && state.owned.includes('adv_supply');

    if (!hasBasic && !hasAdv) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('실험대', x + w / 2, y + h / 2 + 2);
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x + 14, y + 14, 10, 14);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(x + 28, y + 16, 10, 12);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x + 44, y + 14, 16, 14);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x + 47, y + 17, 4, 8);
      ctx.fillRect(x + 53, y + 17, 4, 8);
      if (hasAdv) {
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(x + 66, y + 14, 14, 14);
      }
    }

    if (state.mode === 'rush' && state.workbenches && workbenchId) {
      const wb = state.workbenches[workbenchId];
      if (wb && wb.status === 'running' && wb.totalSec > 0) {
        const pct = Math.min(1, wb.elapsedSec / wb.totalSec);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 6, y + h - 8, w - 12, 6);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x + 7, y + h - 7, Math.floor((w - 14) * pct), 4);
      } else if (wb && wb.status === 'ready_pickup') {
        drawPickupBadge(ctx, x, y, w, tick);
      }
    }
  }

  function drawEmptySlot(ctx, x, y, w, h, label) {
    ctx.save();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
    ctx.fillStyle = 'rgba(71, 85, 105, 0.72)';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + 3);
    ctx.restore();
  }

  window.NFS.sprites = {
    drawChibiCharacter,
    drawPortrait,
    drawTile,
    drawPathOverlay,
    drawMapObject
  };
})();
