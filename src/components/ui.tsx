import {useMemo, type ReactNode} from 'react';
import {Image, PixelRatio, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle} from 'react-native';
import {sprite} from '../gfx/art';
import {Canvas} from '../gfx/canvas2d';
import {sound} from '../game/audio';

export const colors = {
  gold: '#ffda87',
  ivory: '#fff1cc',
  stone: '#2c2b33',
  slab: 'rgba(14,18,28,0.88)',
  edge: '#cca668',
  dark: '#0c0a08',
  green: '#57d94b',
  red: '#e44929',
  warn: '#ff7a62',
};
export const serif = Platform.select({ios: 'Georgia', default: 'serif'});

const images = new Map<string, string>();
// A sprite from the game's own atlases, team-tinted like on the battlefield.
// It is a plain image on purpose: a Skia view per icon costs a GPU surface
// each, and such static views sometimes stay blank after mounting.
export function Icon({k, faction = 0, owner = faction, size = 40, dim = false}: {
  k: string; faction?: number; owner?: number; size?: number; dim?: boolean;
}) {
  const uri = useMemo(() => {
    const key = [k, faction, owner, size].join();
    let src = images.get(key);
    if (!src) {
      const px = PixelRatio.getPixelSizeForLayoutSize(size), c = new Canvas(px);
      c.getContext().drawImage(sprite(k, faction, owner), 0, 0, px, px);
      src = 'data:image/png;base64,' + c.snapshot().encodeToBase64();
      images.set(key, src);
    }
    return src;
  }, [k, faction, owner, size]);
  return <Image source={{uri}} fadeDuration={0} style={{width: size, height: size, opacity: dim ? 0.38 : 1}} />;
}

// Menu parts in the look of the web version: a carved brass frame, blued
// steel buttons, and bronze for the main action or the chosen option.

// Georgia has no small capitals of its own, so they are set by size.
export function Caps({children, size = 16, color = colors.ivory}: {children: string; size?: number; color?: string}) {
  return (
    <Text style={[styles.caps, {color, fontSize: size * 0.8}]} numberOfLines={1}>
      {children.split(' ').map((word, i) => (
        <Text key={i}>{i ? ' ' : ''}<Text style={{fontSize: size}}>{word.charAt(0).toUpperCase()}</Text>{word.slice(1).toUpperCase()}</Text>
      ))}
    </Text>
  );
}

export function Frame({title, children, style}: {title?: string; children: ReactNode; style?: StyleProp<ViewStyle>}) {
  return (
    <View style={[styles.frame, style]}>
      {!!title && (
        <View accessible accessibilityRole="header" accessibilityLabel={title} style={styles.heading}>
          <Caps size={24} color={colors.gold}>{title}</Caps>
          <View style={styles.rule} />
        </View>
      )}
      {children}
    </View>
  );
}

export function SteelButton({label, icon, detail, featured, disabled, onPress, style}: {
  label: string; icon?: string; detail?: string; featured?: boolean; disabled?: boolean; onPress: () => void; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable onPress={() => { sound('click'); onPress(); }} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={({pressed}) => [styles.steel, !icon && {justifyContent: 'center'}, featured && styles.bronze, disabled && styles.off,
        pressed && {transform: [{translateY: 1}], opacity: 0.85}, style]}>
      {!!icon && <View style={styles.portrait}><Icon k={icon} size={28} /></View>}
      <View style={icon ? {flex: 1} : undefined}>
        <Caps size={featured && icon ? 19 : 16} color={disabled ? '#a8b1bf' : featured ? '#ffdd90' : colors.ivory}>{label}</Caps>
        {!!detail && <Text style={styles.detail} numberOfLines={1}>{detail}</Text>}
      </View>
      {featured && !!icon && <View style={styles.gem} />}
    </Pressable>
  );
}

// A labelled row of choices. Without a value it is a row of actions.
export function Choice<T extends string | number | boolean>({label, value, options, onChange}: {
  label: string; value?: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <View style={styles.choice}>
      <Text style={styles.choiceLabel}>{label}</Text>
      <View style={styles.choices}>
        {options.map(([v, name]) => {
          const on = v === value;
          return (
            <Pressable key={name} onPress={() => { onChange(v); sound('click'); }} accessibilityRole="button" accessibilityLabel={label + ' ' + name}
              accessibilityState={{selected: on}} hitSlop={{top: 3, bottom: 3}}
              style={({pressed}) => [styles.steel, styles.option, on && styles.bronze, pressed && {opacity: 0.8}]}>
              <Text style={[styles.optionText, on && {color: '#ffdd90'}]} numberOfLines={1}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Bar({value, color, height = 5}: {value: number; color: string; height?: number}) {
  return (
    <View style={[styles.bar, {height}]}>
      <View style={{width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: '100%', backgroundColor: color}} />
    </View>
  );
}

// Shared plates for controls that are not plain buttons.
export const steel = {get plate() { return styles.steel; }, get bronze() { return styles.bronze; }};

const shadow = {textShadowColor: '#000', textShadowOffset: {width: 1, height: 2}, textShadowRadius: 1};
const styles = StyleSheet.create({
  caps: {fontFamily: serif, fontWeight: 'bold', letterSpacing: 0.4, ...shadow},
  frame: {
    padding: 16,
    gap: 7,
    backgroundColor: '#0b1322',
    backgroundImage: 'linear-gradient(155deg, #1a2b42 0%, #080e1c 72%)',
    boxShadow: '0 0 0 2px #110e09, 0 0 0 4px #a07c44, 0 14px 32px rgba(0,0,0,0.75), inset 0 0 0 2px #05080f, inset 0 0 0 3px #ae8649, inset 0 0 0 6px #0b1221',
  },
  heading: {alignItems: 'center', gap: 6, marginBottom: 2},
  rule: {height: 2, alignSelf: 'stretch', backgroundImage: 'linear-gradient(90deg, rgba(228,181,99,0), #e4b563, rgba(228,181,99,0))'},
  steel: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    backgroundColor: '#1f3149',
    backgroundImage: 'linear-gradient(180deg, #3a4d67 0%, #22344c 48%, #1a2b41 51%, #101d2f 100%)',
    boxShadow: '0 2px 2px rgba(0,0,0,0.6), inset 0 0 0 1px #83765d, inset 0 2px 0 #7d8c9c, inset 0 -3px 0 #080d18',
  },
  bronze: {
    backgroundColor: '#52351b',
    backgroundImage: 'linear-gradient(180deg, #7a5730 0%, #52371f 48%, #412814 51%, #2b1a0b 100%)',
    boxShadow: '0 2px 3px rgba(2,5,11,0.9), inset 0 0 0 1px #e0ac54, inset 0 3px 0 rgba(226,182,120,0.6), inset 0 -3px 0 #150d07',
  },
  off: {backgroundColor: '#0b1221', backgroundImage: 'none', boxShadow: 'inset 0 0 0 1px #384250'},
  portrait: {borderWidth: 1, borderColor: '#c19758', boxShadow: '0 0 0 2px #0b0905'},
  detail: {fontFamily: serif, fontSize: 12, color: '#dbcdaf', ...shadow},
  gem: {width: 11, height: 11, marginHorizontal: 8, transform: [{rotate: '45deg'}], borderWidth: 1.5, borderColor: '#e8c987',
    backgroundColor: '#c81715', backgroundImage: 'linear-gradient(135deg, #ffad66 0%, #c81715 50%, #600808 51%)', boxShadow: '0 0 0 2px #1f0d05'},
  choice: {flexDirection: 'row', alignItems: 'center', gap: 10},
  choiceLabel: {width: 92, fontFamily: serif, fontSize: 15, color: colors.ivory, ...shadow},
  choices: {flex: 1, flexDirection: 'row', gap: 5},
  option: {flex: 1, minHeight: 38, paddingHorizontal: 4, justifyContent: 'center'},
  optionText: {fontFamily: serif, fontWeight: 'bold', fontSize: 14, color: colors.ivory, fontVariant: ['lining-nums'], ...shadow},
  bar: {backgroundColor: '#120f0a', borderWidth: 1, borderColor: '#120f0a', overflow: 'hidden'},
});
