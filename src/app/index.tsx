import {useCallback, useEffect, useState} from 'react';
import {BackHandler, ImageBackground, ScrollView, StyleSheet, Text, View, useWindowDimensions} from 'react-native';
import {router, useFocusEffect, useLocalSearchParams} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {create} from '../core/world';
import {loadArt} from '../gfx/art';
import {loadSounds} from '../game/audio';
import {begin, lastSetup, rememberSetup} from '../game/setup';
import {startGame, gameName, restore, savedAt, dailyKey, dailySeed, dailyBest} from '../game/session';
import {Frame, SteelButton, colors, serif} from '../components/ui';
import {Advanced, CustomGame, GameModes, SaveMode, type Mode} from '../components/setup';

type Page = 'home' | 'custom' | 'advanced' | 'save' | 'modes' | 'load';

// Where the logo sits in title.jpg, as fractions of the screen: the art is
// stretched to fill it. The menu is as wide as the lettering and starts below the gem.
const LOGO = {width: 0.53, bottom: 0.345};
const clock = (t: number) => `${Math.floor(t / 12 / 60)}:${String(Math.floor(t / 12) % 60).padStart(2, '0')}`;

export default function Menu() {
  const insets = useSafeAreaInsets();
  const {width, height} = useWindowDimensions();
  const [titled, setTitled] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState<Page>('home');
  // The setup being edited, and the saved mode it came from, if any.
  const [o, setO] = useState<any>(null);
  const [mode, setMode] = useState<Mode>();
  const [, refresh] = useState(0);

  // A link such as ironvale://?start=skirmish jumps straight into a match.
  const {start} = useLocalSearchParams<{start?: string}>();
  // The sprite sheets are 14 MB, so they wait until the title picture is up;
  // loading them together leaves the menu on a black screen.
  useEffect(() => {
    if (!titled) return;
    loadSounds();
    loadArt().then(() => {
      setReady(true);
      if (start === 'skirmish') {
        startGame(create({size: 48, opponents: 1, difficulty: 1, seed: 8392, rival: 1}));
        router.push('/game');
      }
    }, (e: Error) => setError(String(e?.message || e)));
  }, [start, titled]);
  // Saves change while a match runs.
  useFocusEffect(useCallback(() => refresh((n) => n + 1), []));

  const custom = (setup: any = lastSetup(), from?: Mode) => {
    setO(setup);
    setMode(from);
    setPage('custom');
  };
  const parent: Page = page === 'advanced' || page === 'save' ? 'custom' : page === 'custom' && mode ? 'modes' : 'home';
  const back = () => setPage(parent);
  useFocusEffect(useCallback(() => {
    if (page === 'home') return;
    const press = BackHandler.addEventListener('hardwareBackPress', () => {
      setPage(parent);
      return true;
    });
    return () => press.remove();
  }, [page, parent]));

  const play = (s: any) => {
    startGame(s);
    router.push('/game');
  };
  const load = (slot: number) => {
    try {
      play(restore(slot));
    } catch (e: any) {
      setError(e?.message || 'Could not load that save');
    }
  };
  const today = dailyKey();
  const best = dailyBest(today);

  // The autosave's own title and clock, as on the web version's Continue.
  let saved: any = null;
  if (ready && page === 'home' && savedAt(0)) try { saved = restore(0); } catch {}

  return (
    <ImageBackground source={require('../../assets/art/title.jpg')} style={styles.fill} resizeMode="stretch"
      fadeDuration={0} onLoadEnd={() => setTitled(true)}>
      <View style={[styles.fill, page === 'home' ? styles.dusk : styles.dim]}>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, page === 'home'
          ? {paddingTop: height * LOGO.bottom, paddingBottom: Math.max(insets.bottom, 10)}
          : {paddingLeft: insets.left + 16, paddingRight: insets.right + 16}]}>
          {titled && !ready && <Text style={styles.note}>{error || 'Loading art…'}</Text>}
          {ready && page === 'home' && (
            <Frame style={[styles.home, {width: Math.max(400, width * LOGO.width)}]}>
              {saved && <SteelButton featured icon="rally" label="Continue" style={styles.whole} onPress={() => load(0)}
                detail={`${gameName(saved)} · ${clock(saved.time)}`} />}
              <SteelButton icon="attack" label="Custom Game" featured={!saved} style={saved ? styles.half : styles.whole} onPress={() => custom()} />
              <SteelButton icon="build" label="Game Modes" style={styles.half} onPress={() => setPage('modes')} />
              <SteelButton icon="hold" label="Load Game" style={styles.half} onPress={() => setPage('load')} />
              <SteelButton icon="patrol" label="Daily Battle" detail={best ? `Best ${clock(best)}` : undefined} style={styles.half} onPress={() =>
                play(create({size: 56, seed: dailySeed(today), opponents: 1, difficulty: 1, theme: dailySeed(today) % 4, daily: today}))} />
              {!!error && <Text style={[styles.note, styles.whole]}>{error}</Text>}
            </Frame>
          )}
          {ready && page === 'custom' && (
            <CustomGame o={o} mode={mode} onChange={setO} onBack={back} onSave={() => setPage('save')} onAdvanced={() => setPage('advanced')}
              onStart={() => {
                if (!mode) rememberSetup(o);
                play(begin(o, mode?.name));
              }} />
          )}
          {ready && page === 'advanced' && <Advanced o={o} onChange={setO} onDone={back} />}
          {ready && page === 'save' && <SaveMode o={o} mode={mode} onBack={back} onSaved={() => setPage('modes')} />}
          {ready && page === 'modes' && (
            <GameModes onBack={back} onNew={() => custom()} onEdit={custom} onPlay={(setup, m) => play(begin(setup, m.name))} />
          )}
          {ready && page === 'load' && (
            <Frame title="Load Game" style={styles.panel}>
              {[0, 1, 2, 3].map((slot) => {
                const at = savedAt(slot);
                return (
                  <View key={slot} style={styles.slot}>
                    <Text style={[styles.body, styles.fill]}>
                      {slot ? `Slot ${slot}` : 'Autosave'} · {at ? new Date(at).toLocaleString() : 'Empty'}
                    </Text>
                    <SteelButton label="Load" disabled={!at} style={styles.action} onPress={() => load(slot)} />
                  </View>
                );
              })}
              {!!error && <Text style={styles.note}>{error}</Text>}
              <SteelButton label="Back" onPress={() => setPage('home')} />
            </Frame>
          )}
        </ScrollView>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  fill: {flex: 1},
  dusk: {backgroundImage: 'linear-gradient(180deg, rgba(8,11,25,0.05) 28%, rgba(3,6,17,0.33) 83%, rgba(3,6,17,0.6) 100%)'},
  dim: {backgroundColor: 'rgba(4,5,12,0.55)'},
  scroll: {flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8},
  home: {maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap'},
  whole: {width: '100%'},
  half: {flexGrow: 1, flexBasis: '45%'},
  panel: {width: 560, maxWidth: '100%'},
  action: {width: 104},
  slot: {flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: '#74634a', paddingBottom: 7},
  body: {color: colors.ivory, fontFamily: serif, fontSize: 14, lineHeight: 19},
  note: {color: colors.ivory, fontFamily: serif, fontSize: 16, textAlign: 'center', marginTop: 8,
    textShadowColor: '#000', textShadowOffset: {width: 1, height: 1}, textShadowRadius: 2},
});
