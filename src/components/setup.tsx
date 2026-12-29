import {useEffect, useState} from 'react';
import {Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {opening} from '../core/world';
import {TEAMS, armies, colors as teamColors, factions, label, openings, startBuildings} from '../core/data';
import {surveyMap} from '../gfx/preview';
import {sound} from '../game/audio';
import {
  setup, alliances, allianceOf, nextTeam, sides, summary, presetOf, randomSeed,
  savedModes, modeSetup, modeLines, storeMode, deleteMode, begin,
} from '../game/setup';
import {Choice, Frame, Icon, SteelButton, colors, serif, steel} from './ui';

export type Mode = {name: string; fresh: boolean; setup: any};
type Options = [any, string][];

// Screens that fill the height, so the actions never scroll out of reach.
function usePanel() {
  const {width, height} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return {
    width: Math.min(860, width - insets.left - insets.right - 24),
    height: Math.min(640, height - insets.top - Math.max(insets.bottom, 8) - 16),
  };
}

// The survey map follows the setup a moment later, so quick taps stay quick.
function Survey({o, size}: {o: any; size: number}) {
  const [uri, setUri] = useState('');
  const key = JSON.stringify([o.size, o.seed, o.theme, o.layout, o.opponents, o.start]);
  useEffect(() => {
    const [mapSize, seed, theme, layout, opponents, start] = JSON.parse(key);
    const timer = setTimeout(() => setUri(surveyMap(begin({size: mapSize, seed, theme, layout, opponents, start}, ''))), 120);
    return () => clearTimeout(timer);
  }, [key]);
  return (
    <View style={[styles.chart, {width: size + 4, height: size + 4}]}>
      {!!uri && <Image source={{uri}} fadeDuration={0} style={{width: size, height: size}} accessibilityLabel="Map preview. The white square marks your hall." />}
    </View>
  );
}

export function CustomGame({o, mode, onChange, onBack, onSave, onAdvanced, onStart}: {
  o: any; mode?: Mode; onChange: (o: any) => void; onBack: () => void; onSave: () => void; onAdvanced: () => void; onStart: () => void;
}) {
  const panel = usePanel();
  const chart = Math.max(96, Math.min(280, panel.height - 236));
  return (
    <Frame title={mode ? 'Edit Game Mode' : 'Custom Game'} style={panel}>
      <View style={styles.columns}>
        <ScrollView style={styles.fill} contentContainerStyle={styles.rows} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
          {setup.map(([name, k, options]) => (
            <Choice key={k as string} label={name as string} value={o[k as string]} options={options as Options}
              onChange={(v) => onChange({...o, [k as string]: v})} />
          ))}
          <View style={styles.row}>
            <Text style={styles.label}>Map seed</Text>
            <TextInput style={styles.input} value={String(o.seed)} keyboardType="number-pad" maxLength={9} selectTextOnFocus
              accessibilityLabel="Map seed" onChangeText={(v) => onChange({...o, seed: Number(v.replace(/\D/g, '')) >>> 0})} />
          </View>
        </ScrollView>
        <View style={styles.scout}>
          <Survey o={o} size={chart} />
          <Text style={styles.small}>{o.layout ? 'Winding forest roads, no water' : 'Open country around a lake'}</Text>
          <SteelButton label="New Map" style={styles.wide} onPress={() => onChange({...o, seed: randomSeed()})} />
        </View>
      </View>
      <Text style={styles.summary} numberOfLines={1}>
        You: {summary(o.start[0])} · Computers: {summary(o.start[1])}{o.opponents > 1 ? ' · ' + sides(o) : ''}
      </Text>
      <View style={styles.actions}>
        <SteelButton label="Back" style={styles.fill} onPress={onBack} />
        <SteelButton label={mode ? 'Save Changes' : 'Save Mode'} style={styles.fill} onPress={onSave} />
        <SteelButton label="Advanced" style={styles.fill} onPress={onAdvanced} />
        <SteelButton featured label="Start Game" style={styles.fill} onPress={onStart} />
      </View>
    </Frame>
  );
}

// Who starts with what. Presets fill the form, and every part can be changed.
export function Advanced({o, onChange, onDone}: {o: any; onChange: (o: any) => void; onDone: () => void}) {
  const panel = usePanel();
  const [side, setSide] = useState(0);
  const plan = o.start[side], faction = side ? (o.rival === 2 ? 1 : o.rival) : o.faction;
  const alliance = allianceOf(o), preset = presetOf(plan);
  const set = (change: any) => onChange({...o, start: o.start.map((p: any, i: number) => i === side ? opening({...plan, ...change}) : p)});
  const custom: Options = [[-1, 'Custom']];
  const workers = [...new Set([1, 2, 3, 5, 8, 12, plan.workers as number])].sort((a, b) => a - b);
  return (
    <Frame title="Advanced Settings" style={panel}>
      <ScrollView style={styles.fill} contentContainerStyle={styles.rows}>
        {o.opponents > 1 ? (
          <>
            <Choice label="Teams" value={alliance} onChange={(v) => { if (v >= 0) onChange({...o, teams: (alliances[v][1] as number[]).slice()}); }}
              options={[...alliances.map(([name], i) => [i, name] as [number, string]), ...(alliance < 0 ? custom : [])]} />
            <View style={styles.wrap}>
              {o.teams.slice(0, o.opponents + 1).map((team: number, i: number) => (
                <Pressable key={i} accessibilityRole="button" accessibilityHint="Changes the team"
                  accessibilityLabel={(i ? 'Computer ' + i : 'You') + ', ' + (team ? 'team ' + team : 'no team')}
                  onPress={() => { sound('click'); onChange({...o, teams: nextTeam(o, i)}); }}
                  style={({pressed}) => [steel.plate, styles.chip, {borderLeftColor: teamColors[i]}, pressed && styles.pressed]}>
                  <Text style={styles.body}>{i ? 'Computer ' + i : 'You'}</Text>
                  <Text style={[styles.body, {color: team ? colors.gold : '#a8b1bf'}]}>{team ? 'Team ' + team : 'No team'}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.small}>Tap a side to change its team ({TEAMS} teams at most). Teammates share sight and defend each other.</Text>
          </>
        ) : <Text style={styles.small}>Choose at least two opponents to form teams.</Text>}
        <View style={styles.rule} />
        <Choice label="Setup for" value={side} options={[[0, 'You'], [1, 'Computers']]} onChange={setSide} />
        <Choice label="Preset" value={preset} onChange={(v) => { if (v >= 0) set(openings[v][1]); }}
          options={[...openings.map(([name], i) => [i, name] as [number, string]), ...(preset < 0 ? custom : [])]} />
        <Choice label="Hall" value={plan.hall} onChange={(hall) => set({hall})}
          options={[0, 1, 2, 3].map((i) => [i, i ? label(['hall', 'tier2', 'tier3'][i - 1], faction) : 'None'])} />
        <Choice label={label('worker', faction) + 's'} value={plan.workers} onChange={(n) => set({workers: n})}
          options={workers.map((n) => [n, String(n)])} />
        <Choice label="Army" value={plan.army} onChange={(army) => set({army})}
          options={armies.map(([name], i) => [i, name as string])} />
        <Text style={styles.small}>Extra buildings · {side && o.rival === 2 ? 'Mixed factions' : factions[faction]}</Text>
        <View style={styles.wrap}>
          {startBuildings.map((k) => {
            const on = plan.buildings.includes(k);
            return (
              <Pressable key={k} accessibilityRole="switch" accessibilityState={{checked: on}} accessibilityLabel={label(k, faction)}
                onPress={() => { sound('click'); set({buildings: on ? plan.buildings.filter((b: string) => b !== k) : [...plan.buildings, k]}); }}
                style={({pressed}) => [steel.plate, styles.toggle, on && steel.bronze, pressed && styles.pressed]}>
                <Icon k={k} faction={faction} size={30} dim={!on} />
                <Text style={[styles.body, styles.fill, {color: on ? '#ffdd90' : '#a8b1bf'}]} numberOfLines={1}>{label(k, faction)}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.small}>A side without a hall gets enough gold and lumber to build one. Farms are added to feed the army, and Watchtowers come in pairs.</Text>
      </ScrollView>
      <View style={styles.actions}>
        <SteelButton label="Reset" style={styles.fill} onPress={() => onChange({...o, teams: (alliances[0][1] as number[]).slice(), start: [opening(), opening()]})} />
        <SteelButton featured label="Done" style={styles.fill} onPress={onDone} />
      </View>
    </Frame>
  );
}

export function GameModes({onBack, onNew, onEdit, onPlay}: {
  onBack: () => void; onNew: () => void; onEdit: (o: any, mode: Mode) => void; onPlay: (o: any, mode: Mode) => void;
}) {
  const panel = usePanel();
  // Drawn once per visit, so what the list says is what Play starts.
  const [entries, setEntries] = useState(() => list());
  const [doomed, setDoomed] = useState('');
  return (
    <Frame title="Game Modes" style={[panel, {width: Math.min(760, panel.width)}]}>
      <ScrollView style={styles.fill} contentContainerStyle={styles.rows}>
        {!entries.length && <Text style={[styles.body, styles.empty]}>No saved modes yet. Set up a match the way you like it, then choose Save Mode.</Text>}
        {entries.map(({mode, o, lines}) => (
          <View key={mode.name} style={styles.mode}>
            <View style={styles.fill}>
              <Text style={styles.name} numberOfLines={1}>{mode.name}</Text>
              {doomed === mode.name ? <Text style={styles.small}>Delete this mode?</Text>
                : lines.map((line) => <Text key={line} style={styles.small} numberOfLines={2}>{line}</Text>)}
            </View>
            {doomed === mode.name ? (
              <>
                <SteelButton label="Keep" style={styles.action} onPress={() => setDoomed('')} />
                <SteelButton label="Delete" style={styles.action} onPress={() => { deleteMode(mode.name); setDoomed(''); setEntries(list()); }} />
              </>
            ) : (
              <>
                <SteelButton featured label="Play" style={styles.action} onPress={() => onPlay(o, mode)} />
                <SteelButton label="Edit" style={styles.action} onPress={() => onEdit(o, mode)} />
                <SteelButton label="Delete" style={styles.action} onPress={() => setDoomed(mode.name)} />
              </>
            )}
          </View>
        ))}
      </ScrollView>
      <View style={styles.actions}>
        <SteelButton label="Back" style={styles.fill} onPress={onBack} />
        <SteelButton label="New Mode" style={styles.fill} onPress={onNew} />
      </View>
    </Frame>
  );
}
function list() {
  return savedModes().map((mode: Mode) => {
    const o = modeSetup(mode);
    return {mode, o, lines: modeLines(mode, o)};
  });
}

export function SaveMode({o, mode, onBack, onSaved}: {o: any; mode?: Mode; onBack: () => void; onSaved: () => void}) {
  const [name, setName] = useState(mode?.name || '');
  const [fresh, setFresh] = useState(mode ? !!mode.fresh : true);
  const [error, setError] = useState('');
  const store = (replace: boolean) => {
    const problem = storeMode(name, fresh, o, replace ? mode?.name : '');
    if (problem) setError(problem);
    else onSaved();
  };
  return (
    <Frame title={mode ? 'Save Changes' : 'Save Mode'} style={styles.save}>
      <View style={styles.row}>
        <Text style={styles.label}>Name</Text>
        <TextInput style={styles.input} value={name} onChangeText={(v) => { setName(v); setError(''); }} maxLength={32} autoFocus
          placeholder="My game mode" placeholderTextColor="#8f8a7c" accessibilityLabel="Name" returnKeyType="done" onSubmitEditing={() => store(!!mode)} />
      </View>
      <Choice label="Map" value={fresh} options={[[true, 'New map each time'], [false, 'Always map ' + o.seed]]} onChange={setFresh} />
      {!!error && <Text style={[styles.body, {color: colors.warn, textAlign: 'center'}]}>{error}</Text>}
      <View style={styles.actions}>
        <SteelButton label="Back" style={styles.fill} onPress={onBack} />
        {!!mode && <SteelButton label="Save as New" style={styles.fill} onPress={() => store(false)} />}
        <SteelButton featured label={mode ? 'Save Changes' : 'Save'} style={styles.fill} onPress={() => store(!!mode)} />
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  fill: {flex: 1},
  columns: {flex: 1, flexDirection: 'row', gap: 16},
  rows: {gap: 7, paddingVertical: 2},
  row: {flexDirection: 'row', alignItems: 'center', gap: 10},
  wrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  scout: {alignItems: 'center', gap: 6, minWidth: 170},
  wide: {alignSelf: 'stretch'},
  chart: {borderWidth: 2, borderColor: '#d9ab61', backgroundColor: '#04080f'},
  label: {width: 92, fontFamily: serif, fontSize: 15, color: colors.ivory},
  input: {flex: 1, minHeight: 40, paddingHorizontal: 10, paddingVertical: 6, fontFamily: serif, fontSize: 16, color: colors.ivory,
    backgroundColor: '#1a1b25', borderWidth: 2, borderColor: '#75674e'},
  body: {fontFamily: serif, fontSize: 14, lineHeight: 19, color: colors.ivory, fontVariant: ['lining-nums']},
  name: {fontFamily: serif, fontSize: 16, fontWeight: 'bold', color: colors.gold},
  small: {fontFamily: serif, fontSize: 12, lineHeight: 16, color: '#dbcdaf', fontVariant: ['lining-nums']},
  summary: {fontFamily: serif, fontSize: 13, color: '#dbcdaf', fontVariant: ['lining-nums'], borderLeftWidth: 3, borderLeftColor: '#deb76c',
    backgroundColor: 'rgba(5,10,19,0.6)', paddingHorizontal: 10, paddingVertical: 3},
  rule: {height: 1, backgroundColor: '#836844', marginVertical: 3},
  chip: {width: '23.5%', flexGrow: 1, minHeight: 44, paddingHorizontal: 8, justifyContent: 'space-between', borderLeftWidth: 6, gap: 4},
  toggle: {width: '23.5%', flexGrow: 1, minHeight: 44, paddingHorizontal: 6, gap: 6},
  pressed: {opacity: 0.8},
  mode: {flexDirection: 'row', alignItems: 'center', gap: 7, borderBottomWidth: 1, borderBottomColor: '#74634a', paddingBottom: 7},
  empty: {textAlign: 'center', marginTop: 24},
  action: {minWidth: 76},
  actions: {flexDirection: 'row', gap: 8, marginTop: 2},
  save: {width: 560, maxWidth: '100%'},
});
