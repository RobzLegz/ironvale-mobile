import {useEffect, useRef, useState} from 'react';
import {AccessibilityInfo, Animated, AppState, Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent} from 'react-native';
import {Redirect, router} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {SkiaPictureView} from '@shopify/react-native-skia';
import {TICK, defs as unitDefs, tech as techDefs, resources} from '../core/data';
import {food} from '../core/economy';
import {allied} from '../core/grid';
import {stats} from '../core/combat';
import {selected, create, message} from '../core/world';
import {draw, resize, view} from '../gfx/render';
import {drawMinimap} from '../gfx/minimap';
import {record} from '../gfx/canvas2d';
import {session, startGame, gameName, step, autosave, saveSlot, endGame, setPaused, setSpeed} from '../game/session';
import {createTouch} from '../game/touch';
import {sound, volume, setVolume, levels} from '../game/audio';
import {
  onFeedback, activity, options, act, locked, desc, nameOf, title, choose, issue,
  nextIdle, idleCount, selectArmy, hasArmy, home, locate, recall, assign, freeSlot, lookAt,
} from '../game/commands';
import {Bar, Choice, Frame, Icon, SteelButton, colors, serif} from '../components/ui';

const defs = unitDefs as Record<string, any>, tech = techDefs as Record<string, any>;
const MINI = 92, CELL = 46, EDGE = 8;
type Tip = {text: string; cost?: number[]; food?: number; short?: boolean[]; note?: string};
// The Clans play from dark timber and hammered bronze, the Kingdom from blued steel.
const skins = [
  {panel: {backgroundColor: 'rgba(10,13,20,0.72)', borderColor: 'rgba(149,116,81,0.75)'}, cell: 'rgba(14,18,28,0.9)', gold: colors.gold},
  {panel: {backgroundColor: 'rgba(42,26,15,0.84)', borderColor: '#8a4a24'}, cell: 'rgba(43,27,18,0.94)', gold: '#ffc46b'},
];
const clock = (t: number) => String(Math.floor(t / TICK / 60)).padStart(2, '0') + ':' + String(Math.floor(t / TICK) % 60).padStart(2, '0');
const haptic = {
  select: () => Haptics.selectionAsync(),
  click: () => Haptics.selectionAsync(),
  group: () => Haptics.selectionAsync(),
  order: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  place: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
} as Record<string, () => Promise<void>>;
// Which effect of the desktop game answers each command.
const effect: Record<string, string> = {select: 'select', click: 'click', order: 'move', place: 'move', magic: 'magic'};
onFeedback((kind: string, faction?: number) => {
  haptic[kind]?.().catch(() => {});
  if (effect[kind]) sound(effect[kind], faction);
});

// Hand a freshly recorded frame to a SkiaPictureView without a React render.
function show(ref: React.RefObject<SkiaPictureView | null>, picture: unknown) {
  const v = ref.current;
  if (!v) return;
  (globalThis as any).SkiaViewApi.setJsiProperty(v.nativeId, 'picture', picture);
  v.redraw();
}
const points = (e: GestureResponderEvent) =>
  e.nativeEvent.touches.map((t) => ({x: t.pageX, y: t.pageY}));

export default function Game() {
  const game = session();
  if (!game) return <Redirect href="/" />;
  return <Battle key={game.id} />;
}

function Battle() {
  // The match is a mutable object advanced by the game loop; read it fresh
  // on every HUD refresh instead of memoizing.
  'use no memo';
  const game = session();
  const {s, ui} = game;
  const {width, height} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const field = useRef<SkiaPictureView>(null);
  const mini = useRef<SkiaPictureView>(null);
  const size = useRef({w: width, h: height});
  const [, setHud] = useState(0);
  const [menu, setMenu] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [touch] = useState(() => createTouch(game, {
    onHold: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  }));

  useEffect(() => {
    size.current = {w: width, h: height};
    resize(width, height, view.zoom || game.ui.zoom, game.s);
  }, [width, height, game]);

  useEffect(() => {
    if (!game.s.time) home(game.s);
    let raf = 0, last = performance.now(), mapKey = '';
    const hear = (k: string, f: number, e: any) => {
      sound(k, f);
      if (k === 'alarm') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      else if (k === 'ready' && e && !e.owner) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
    };
    const frame = (now: number) => {
      const g = session();
      if (!g) return;
      step(g, (now - last) / 1000, hear);
      last = now;
      const {w, h} = size.current;
      show(field, record(w, h, (ctx: any) => {
        ctx.sk.scale(view.zoom, view.zoom);
        draw(ctx, g.s, g.ui, g.paused ? 0 : g.acc);
      }));
      const key = [g.s.time, Math.round(g.s.camera.x), Math.round(g.s.camera.y), view.zoom].join();
      if (key !== mapKey) {
        mapKey = key;
        show(mini, record(MINI, MINI, (ctx: any) => drawMinimap(ctx, g.s, MINI)));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const hud = setInterval(() => setHud((n) => n + 1), 150);
    const app = AppState.addEventListener('change', (state) => {
      const g = session();
      if (state !== 'active' && g) {
        autosave(g.s);
        setPaused(g, true);
        setMenu(true);
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(hud);
      app.remove();
    };
  }, [game]);

  const pause = (open: boolean) => {
    if (open) sound('click');
    setPaused(game, open);
    setMenu(open);
  };
  const quit = () => {
    autosave(s);
    endGame();
    router.replace('/');
  };
  const p = s.players[0];
  const list = selected(s);
  const u = list[0];
  const rows: (string | null)[][] = options(s, u, ui);
  const idle = idleCount(s), alarm = s.alarm > s.time, free = freeSlot(s);
  const kinds: string[] = [...new Set<string>(list.map((e: any) => e.kind))];
  const say = (line: Tip) => {
    setTip(line);
    clearTimeout(tipTimer.current);
    tipTimer.current = setTimeout(() => setTip(null), 3500);
  };
  const skin = skins[p.faction], dry = s.opts.layout === 1;
  const [used, cap] = food(s, p);
  const aiming = ui.build ? (ui.queue ? 'Tap to build, then place the next one' : 'Drag to move, tap it to build')
    : ui.action ? nameOf(s, ui.action) + ': tap a target' : ui.queue ? 'Queue: tap each stop in turn' : '';
  // The shared simulation words its alarm for a keyboard.
  const news = s.until > s.time ? s.notice.replace('!  Space to locate', '! Tap the hall button') : '';
  const notice: Tip = tip || {text: news || aiming || s.opts.goal || ''};

  const name = gameName(s);

  // Minimap: tap or drag to look; with a command armed, tap to give it there.
  const look = (e: GestureResponderEvent, first: boolean) => {
    const {locationX, locationY} = e.nativeEvent;
    const fx = Math.max(0, Math.min(1, locationX / MINI)), fy = Math.max(0, Math.min(1, locationY / MINI));
    if (first && ui.action && !ui.build) issue(s, ui, {x: Math.floor(fx * s.n), y: Math.floor(fy * s.n)});
    else lookAt(s, fx, fy);
  };

  return (
    <View style={styles.fill}>
      <SkiaPictureView ref={field} style={StyleSheet.absoluteFill} opaque />
      <View
        style={StyleSheet.absoluteFill}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => touch.begin(points(e))}
        onResponderStart={(e) => touch.begin(points(e))}
        onResponderMove={(e) => touch.move(points(e))}
        onResponderEnd={(e) => touch.end(points(e))}
        onResponderTerminate={() => touch.cancel()}
        onResponderTerminationRequest={() => false}
      />

      {/* Resources and pause */}
      <View pointerEvents="none" style={[styles.bank, skin.panel, {top: insets.top + EDGE, left: insets.left + EDGE}]}>
        <Stock k="gold" text={Math.floor(p.bank[0])} />
        <Stock k="wood" text={Math.floor(p.bank[1])} />
        <Stock k="food" text={used + '/' + cap} warn={used > cap} />
        {p.bank[2] > 0 && !dry && <Stock k="oil" text={Math.floor(p.bank[2])} />}
      </View>
      <Pressable onPress={() => pause(true)} accessibilityRole="button" accessibilityLabel="Pause"
        style={({pressed}) => [styles.pause, skin.panel, {top: insets.top + EDGE, right: insets.right + EDGE}, pressed && {opacity: 0.6}]}>
        <View style={styles.pauseBar} />
        <View style={styles.pauseBar} />
      </Pressable>

      {/* Shortcuts show only when they have something to do. Each has a fixed
          cell, and an empty cell still absorbs taps so none leaks to the map. */}
      <View pointerEvents="box-none" style={[styles.side, {top: insets.top + 46, left: insets.left + EDGE}]}>
        <View pointerEvents="box-none" style={styles.column}>
          {idle ? <Side icon="worker" beckon label={idle + ' idle workers'} badge={idle} onPress={() => nextIdle(s, ui)} />
            : <View style={styles.sideGap} />}
          {hasArmy(s) ? <Side icon="attack" label="Select army" onPress={() => selectArmy(s, ui)} />
            : <View style={styles.sideGap} />}
          {alarm ? <Side icon="hall" hot label="Go to the attack" onPress={() => locate(s, ui)} />
            : <View style={styles.sideGap} />}
        </View>
        <View pointerEvents="box-none" style={styles.column}>
          {['1', '2', '3'].map((g) => s.groups[g]?.length ? (
            <Side key={g} text={g} label={'Group ' + g} onPress={() => recall(s, ui, g)} onLongPress={() => assign(s, g)} />
          ) : g === free ? (
            <Side key={g} text={'+' + g} dim label={'Save as group ' + g} onPress={() => assign(s, g)} />
          ) : <View key={g} pointerEvents="none" style={styles.sideGap} />)}
        </View>
      </View>

      {/* One line of text */}
      <View pointerEvents="none" style={[styles.banner, {top: insets.top + EDGE}]}>
        {!!notice.text && <Notice tip={notice} panel={skin.panel} />}
      </View>

      {/* Minimap */}
      <View style={[styles.mini, {borderColor: skin.panel.borderColor}, {left: insets.left + EDGE, bottom: insets.bottom + EDGE}]}>
        <View
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={(e) => look(e, true)}
          onResponderMove={(e) => look(e, false)}>
          <SkiaPictureView ref={mini} style={{width: MINI, height: MINI}} pointerEvents="none" />
        </View>
      </View>

      {/* Selection. The clear button leads, so it stays put whatever follows it. */}
      {u && (
        <View style={[styles.info, skin.panel, {left: insets.left + EDGE + MINI + 8, bottom: insets.bottom + EDGE}]}>
          <Pressable onPress={() => choose(s, ui, [])} style={styles.close} accessibilityRole="button" accessibilityLabel="Clear selection">
            <Text style={styles.closeText}>×</Text>
          </Pressable>
          {list.length > 1 ? kinds.map((k) => {
            const same = list.filter((e: any) => e.kind === k);
            const hp = same.reduce((n: number, e: any) => n + e.hp, 0) / same.length / defs[k].hp;
            return (
              <Pressable key={k} onPress={() => choose(s, ui, same)} style={styles.member}
                accessibilityRole="button" accessibilityLabel={'Select ' + same.length + ' ' + nameOf(s, k)}>
                <Icon k={k} faction={p.faction} owner={same[0].owner} size={36} />
                <Text style={styles.badge}>{same.length}</Text>
                <Bar value={hp} color={hp > 0.4 ? colors.green : colors.red} height={4} />
              </Pressable>
            );
          }) : <Selected s={s} u={u} say={say} />}
        </View>
      )}

      {/* Commands */}
      {rows.length > 0 && (
        <View style={[styles.grid, {right: insets.right + EDGE, bottom: insets.bottom + EDGE}]}>
          {rows.map((row, y) => (
            <View key={y} style={styles.gridRow}>
              {row.map((k, x) => k ? (
                // Keyed by command: if a cell changes mid-press, the press is dropped.
                <Pressable key={x + k} accessibilityRole="button" accessibilityLabel={nameOf(s, k)}
                  onPress={() => act(s, ui, k)}
                  onLongPress={() => say(desc(s, u, k))}
                  style={({pressed}) => [styles.cell, {backgroundColor: skin.cell, borderColor: skin.panel.borderColor}, (ui.action === k || ui.build === k || (k === 'queue' && ui.queue)) && styles.cellOn, pressed && {opacity: 0.7}]}>
                  <Icon k={k === 'queue' ? 'rally' : k} faction={p.faction} size={CELL - 4} dim={locked(s, u, k)} />
                </Pressable>
              ) : <View key={x} style={styles.gap} />)}
            </View>
          ))}
        </View>
      )}

      {menu && !s.result && (
        <Overlay title="Paused">
          <Text style={styles.goal} numberOfLines={2}>{name} · {clock(s.time)}{s.opts.goal ? '\n' + s.opts.goal : ''}</Text>
          <SteelButton featured icon="rally" label="Resume" onPress={() => pause(false)} />
          <Choice label="Game speed" options={[[0.5, 'Slow'], [1, 'Normal'], [1.5, 'Fast'], [2, 'Very fast']]} value={s.opts.speed as number}
            onChange={(v) => { setSpeed(game, v); setHud((n) => n + 1); }} />
          <Choice label="Sound" options={levels as [number, string][]} value={volume()}
            onChange={(v) => { setVolume(v); setHud((n) => n + 1); }} />
          <Choice label="Save game" options={[[1, 'Slot 1'], [2, 'Slot 2'], [3, 'Slot 3']]}
            onChange={(slot) => {
              message(s, saveSlot(slot, s) ? 'Saved to slot ' + slot : 'Save failed');
              pause(false);
            }} />
          <SteelButton label="Main Menu" onPress={quit} />
        </Overlay>
      )}

      {!!s.result && (
        <Overlay title={s.result}>
          <Text style={styles.goal}>{name} · {clock(s.time)}</Text>
          <SteelButton featured icon="attack" label="Play Again" onPress={() => {
            startGame(create(s.opts));
            router.replace('/game');
          }} />
          <SteelButton label="Main Menu" onPress={quit} />
        </Overlay>
      )}
    </View>
  );
}

function Stock({k, text: value, warn}: {k: string; text: string | number; warn?: boolean}) {
  return (
    <View style={styles.stock}>
      <Icon k={k} size={18} />
      <Text style={[styles.number, warn && {color: colors.red}]}>{value}</Text>
    </View>
  );
}

// Name, health and what it is doing. Hold for the full statistics.
function Selected({s, u, say}: {s: any; u: any; say: (line: Tip) => void}) {
  const player = s.players[u.owner], f = player.faction, d = defs[u.kind], st = stats(s, u), q = u.queue[0];
  const k = u.kind === 'hall' && player.done.includes('tier2') ? 'castle' : u.kind;
  const hp = Math.ceil(u.hp) + '/' + d.hp;
  const friend = allied(s, 0, u.owner);
  const status = u.owner ? (friend ? 'Ally · ' : 'Enemy · ') + hp + ' HP' : u.build ? 'Building' : q ? nameOf(s, q.key) + (u.queue.length > 1 ? ' ×' + u.queue.length : '')
    : u.kind === 'mage' ? 'Mana ' + Math.floor(u.mana) + (u.cast ? ' · ' + Math.ceil(u.cast / TICK) + 's' : '')
    : d.building ? hp + ' HP' : activity(u) + (u.cargo ? ' · ' + Math.floor(u.cargo.n) + ' ' + resources[u.cargo.type] : '');
  const progress = u.build ? 1 - u.build / (d.time * TICK) : q ? 1 - q.left / ((defs[q.key] || tech[q.key]).time * TICK) : -1;
  return (
    <Pressable style={styles.selected}
      onLongPress={() => say({text: title(u, player) + ' · ' + hp + ' HP · Armor ' + st.armor + (d.damage ? ' · Attack ' + st.damage : '')})}>
      <Icon k={k} faction={f} owner={u.owner} size={36} />
      <View style={{flex: 1, gap: 2}}>
        <Text style={[styles.name, {color: skins[s.players[0].faction].gold}]} numberOfLines={1}>{title(u, player)}</Text>
        <Bar value={u.hp / d.hp} color={u.hp > d.hp * 0.4 ? colors.green : colors.red} height={4} />
        <Text style={styles.small} numberOfLines={1}>{status}</Text>
        <View style={[styles.progress, progress < 0 && {opacity: 0}]}>
          <Bar value={progress} color="#f5b641" height={4} />
        </View>
      </View>
    </Pressable>
  );
}

function Side({icon, text: caption, label, badge, onPress, onLongPress, hot, dim, beckon}: {
  icon?: string; text?: string; label: string; badge?: number; onPress: () => void; onLongPress?: () => void; hot?: boolean; dim?: boolean; beckon?: boolean;
}) {
  const faction = session()?.s.players[0].faction ?? 0;
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" accessibilityLabel={label}
      style={({pressed}) => [styles.sideButton, skins[faction].panel, hot && styles.sideHot, pressed && {opacity: 0.6}]}>
      {icon ? <Icon k={icon} faction={faction} size={36} dim={dim} />
        : <Text style={[styles.sideText, dim && {opacity: 0.55}]}>{caption}</Text>}
      {beckon && <Glow />}
      {!!badge && <Text style={styles.badge}>{badge}</Text>}
    </Pressable>
  );
}

// A slow shimmer that draws the eye to workers with nothing to do.
function Glow() {
  const [light] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined, gone = false;
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (still || gone) return;
      loop = Animated.loop(Animated.sequence([1, 0].map((toValue) => Animated.timing(light, {toValue, duration: 800, useNativeDriver: true}))));
      loop.start();
    }, () => {});
    return () => {
      gone = true;
      loop?.stop();
    };
  }, [light]);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glow, {opacity: light}]} />;
}

// A name, a price with icons and one line of help. Red marks what you lack.
function Notice({tip, panel}: {tip: Tip; panel: object}) {
  if (!tip.cost) return <Text style={[styles.notice, panel]} numberOfLines={2}>{tip.text}</Text>;
  const prices = [...tip.cost.map((n, i) => ({k: ['gold', 'wood', 'oil'][i], n, short: tip.short?.[i]})), {k: 'food', n: tip.food || 0, short: false}];
  return (
    <View style={[styles.price, panel]}>
      <View style={styles.priceRow}>
        <Text style={styles.priceName}>{tip.text}</Text>
        {prices.filter((c) => c.n > 0).map((c) => (
          <View key={c.k} style={styles.stock}>
            <Icon k={c.k} size={16} />
            <Text style={[styles.priceName, c.short && {color: colors.warn}]}>{c.n}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.note} numberOfLines={2}>{tip.note}</Text>
    </View>
  );
}

function Overlay({title: heading, children}: {title: string; children: React.ReactNode}) {
  return (
    <View style={styles.overlay}>
      <Frame title={heading} style={styles.menu}>{children}</Frame>
    </View>
  );
}

const text = {color: colors.ivory, fontFamily: serif, textShadowColor: '#000', textShadowOffset: {width: 1, height: 1}, textShadowRadius: 1};
const styles = StyleSheet.create({
  fill: {flex: 1, backgroundColor: '#000'},
  bank: {position: 'absolute', height: 30, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, borderRadius: 4, borderWidth: 1},
  stock: {flexDirection: 'row', alignItems: 'center', gap: 4},
  number: {...text, fontWeight: 'bold', fontSize: 14, minWidth: 32, fontVariant: ['tabular-nums', 'lining-nums']},
  pause: {position: 'absolute', width: 44, height: 44, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', borderRadius: 4, borderWidth: 1},
  pauseBar: {width: 4, height: 15, backgroundColor: colors.ivory},
  side: {position: 'absolute', flexDirection: 'row', gap: 5},
  column: {gap: 5},
  sideGap: {width: 44, height: 44},
  sideButton: {width: 44, height: 44, borderWidth: 1, borderRadius: 4, overflow: 'hidden', alignItems: 'center', justifyContent: 'center'},
  sideHot: {borderColor: colors.red, borderWidth: 2, backgroundColor: '#5a1a12'},
  sideText: {...text, fontSize: 16, fontWeight: 'bold', textAlign: 'center'},
  badge: {...text, position: 'absolute', right: 2, top: 19, fontSize: 14, fontWeight: 'bold', color: colors.gold, fontVariant: ['tabular-nums', 'lining-nums']},
  banner: {position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 6},
  notice: {...text, maxWidth: 300, fontSize: 14, textAlign: 'center', borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 4, overflow: 'hidden'},
  price: {maxWidth: 330, borderWidth: 1, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 5, gap: 2, alignItems: 'center'},
  priceRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  priceName: {...text, fontSize: 14, fontWeight: 'bold', fontVariant: ['lining-nums']},
  note: {...text, fontSize: 13, color: '#d8cbb0', textAlign: 'center'},
  glow: {backgroundColor: 'rgba(255,220,140,0.3)'},
  mini: {position: 'absolute', borderRadius: 4, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(204,166,104,0.6)'},
  info: {position: 'absolute', height: 56, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8, borderRadius: 4, borderWidth: 1},
  selected: {width: 166, flexDirection: 'row', gap: 8, alignItems: 'center'},
  progress: {position: 'absolute', left: 0, right: 0, bottom: -5},
  name: {...text, color: colors.gold, fontWeight: 'bold', fontSize: 13},
  small: {...text, fontSize: 12, fontVariant: ['lining-nums']},
  member: {width: 36, gap: 2},
  close: {alignSelf: 'stretch', width: 36, alignItems: 'center', justifyContent: 'center'},
  closeText: {...text, fontSize: 20, lineHeight: 22},
  grid: {position: 'absolute', flexDirection: 'column-reverse', alignItems: 'flex-end', gap: 4},
  gridRow: {flexDirection: 'row', gap: 4},
  gap: {width: CELL, height: CELL},
  cell: {width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 4, overflow: 'hidden'},
  cellOn: {borderColor: colors.gold, borderWidth: 2, backgroundColor: '#4a3a1a'},
  overlay: {position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(3,4,16,0.6)', alignItems: 'center', justifyContent: 'center'},
  menu: {width: 430},
  goal: {...text, fontSize: 13, lineHeight: 18, textAlign: 'center', fontVariant: ['lining-nums']},
});
