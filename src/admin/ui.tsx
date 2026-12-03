/** Composants de l'administration, repris des maquettes « PorcHub Admin » (écran d'ordinateur). */
import { ComponentRef, ReactNode, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TextStyle, View, ViewStyle } from 'react-native';
import { Icon, IconName } from '@/ui/Icon';
import { Mascot, Mood } from '@/ui/Mascot';
import { colors, fonts } from '@/ui/theme';

export const A = {
  line: '#EFE5D3',
  soft: '#F4EDE0',
  field: '#F9F4EA',
  border: '#E6DBC9',
  kbd: '#D8CBB6',
  green: '#2E9E5B',
  greenBg: '#E3F4E8',
  greenFg: '#1F6E3F',
  redBg: '#F9E3DC',
  amber: '#F5B82E',
  amberBg: '#FFF1C9',
  amberFg: '#6B4A00',
  orangeBg: '#FFE9DC',
  page: '#FBF7EF',
  shadow: '0px 2px 8px rgba(58,26,20,0.06)',
} as const;

export const T = StyleSheet.create({
  h1: { fontFamily: fonts.display, fontSize: 30, lineHeight: 33, color: colors.brun },
  h2: { fontFamily: fonts.display, fontSize: 20, color: colors.brun },
  sub: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.taupe },
  label: { fontFamily: fonts.textBold, fontSize: 13, color: colors.taupe },
  body: { fontFamily: fonts.textSemi, fontSize: 15, color: colors.brun },
  small: { fontFamily: fonts.textSemi, fontSize: 13, color: colors.taupe },
  th: { fontFamily: fonts.textBold, fontSize: 13, color: colors.taupe, letterSpacing: 1, textTransform: 'uppercase' },
});

/* ---------- Mise en page ---------- */
export function Page({ title, subtitle, actions, crumbs, children }: { title: string; subtitle?: ReactNode; actions?: ReactNode; crumbs?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 20 }}>
      {crumbs}
      <View style={styles.pageHead}>
        <View style={{ flexShrink: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={T.h1}>
            {title}
          </Text>
          {subtitle ? typeof subtitle === 'string' ? <Text style={T.sub}>{subtitle}</Text> : subtitle : null}
        </View>
        {actions && <View style={styles.row10}>{actions}</View>}
      </View>
      {children}
    </View>
  );
}

export function Card({ children, style, title, right }: { children?: ReactNode; style?: ViewStyle; title?: string; right?: ReactNode }) {
  return (
    <View style={[styles.card, style]}>
      {title && (
        <View style={[styles.rowBetween, { marginBottom: 14 }]}>
          <Text accessibilityRole="header" style={T.h2}>
            {title}
          </Text>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function Crumbs({ items }: { items: { label: string; onPress?: () => void }[] }) {
  return (
    <View style={styles.row10}>
      {items.map((c, i) => (
        <View key={c.label} style={styles.row10}>
          {i > 0 && <Icon name="chev-r" size={14} color={colors.taupe} />}
          {c.onPress ? (
            <Pressable accessibilityRole="link" onPress={c.onPress} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={[T.body, { fontSize: 14, color: colors.orangeFonce }]}>{c.label}</Text>
            </Pressable>
          ) : (
            <Text style={[T.body, { fontSize: 14, color: colors.brunDoux }]}>{c.label}</Text>
          )}
        </View>
      ))}
    </View>
  );
}

/* ---------- Boutons ---------- */
const KINDS = {
  primary: { bg: colors.orange, fg: colors.brun, border: colors.orange },
  dark: { bg: colors.brun, fg: colors.creme, border: colors.brun },
  outline: { bg: colors.blanc, fg: colors.brun, border: A.border },
  danger: { bg: colors.blanc, fg: colors.rougeFonce, border: colors.rouge },
  dangerFill: { bg: colors.rouge, fg: colors.blanc, border: colors.rouge },
  success: { bg: colors.vertWa, fg: colors.blanc, border: colors.vertWa },
} as const;
export type ButtonKind = keyof typeof KINDS;

export function Button({ label, onPress, kind = 'outline', icon, kbd, disabled, busy, block, a11y }: {
  label: string; onPress: () => void; kind?: ButtonKind; icon?: IconName; kbd?: string; disabled?: boolean; busy?: boolean; block?: boolean; a11y?: string;
}) {
  const k = KINDS[kind];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.btn,
        { backgroundColor: k.bg, borderColor: k.border },
        block && { alignSelf: 'stretch' },
        kind === 'primary' && { boxShadow: '0px 6px 16px rgba(249,106,27,0.3)' },
        (hovered || pressed) && !off && { opacity: 0.88 },
        off && { opacity: 0.5 },
      ]}>
      {icon && <Icon name={icon} size={18} color={k.fg} />}
      <Text style={[styles.btnText, { color: k.fg }]}>{busy ? 'Un instant…' : label}</Text>
      {kbd && <Kbd label={kbd} dark={kind === 'success' || kind === 'dangerFill'} />}
    </Pressable>
  );
}

export function Kbd({ label, dark }: { label: string; dark?: boolean }) {
  return (
    <View style={[styles.kbd, dark && { backgroundColor: 'rgba(255,255,255,0.2)', borderColor: 'rgba(255,255,255,0.5)' }]}>
      <Text style={[styles.kbdText, dark && { color: colors.blanc }]}>{label}</Text>
    </View>
  );
}

/** Petit bouton rond d'icône (fermer, page précédente…). */
export function IconButton({ icon, label, onPress, disabled, size = 44, tone = 'light' }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; size?: number; tone?: 'light' | 'clear' }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[{ width: size, height: size, borderRadius: 99, alignItems: 'center', justifyContent: 'center' }, tone === 'light' && { borderWidth: 2, borderColor: A.border, backgroundColor: colors.blanc }, disabled && { opacity: 0.4 }]}>
      <Icon name={icon} size={18} color={colors.brun} />
    </Pressable>
  );
}

/* ---------- Pastilles ---------- */
const TONES = {
  green: { bg: A.greenBg, fg: A.greenFg, dot: A.green },
  orange: { bg: A.orangeBg, fg: colors.orangeFonce, dot: colors.orange },
  red: { bg: A.redBg, fg: colors.rougeFonce, dot: colors.rouge },
  grey: { bg: A.soft, fg: colors.brunDoux, dot: '#B5A590' },
  dark: { bg: colors.brun, fg: colors.creme, dot: colors.orange },
  amber: { bg: A.amberBg, fg: A.amberFg, dot: A.amber },
} as const;
export type Tone = keyof typeof TONES;

export function Pill({ label, tone = 'grey', dot = true }: { label: string; tone?: Tone; dot?: boolean }) {
  const t = TONES[tone];
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }]}>
      {dot && <View style={[styles.dot, { backgroundColor: t.dot }]} />}
      <Text style={[styles.pillText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

export const SPOT_STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: 'Actif', tone: 'green' },
  pending: { label: 'En attente', tone: 'orange' },
  refused: { label: 'À corriger', tone: 'amber' },
  suspended: { label: 'Suspendu', tone: 'red' },
};

export function CountBadge({ n, active }: { n: number; active?: boolean }) {
  return (
    <View style={[styles.count, { backgroundColor: active ? colors.orange : A.soft }]}>
      <Text style={[styles.countText, { color: colors.brun }]}>{n}</Text>
    </View>
  );
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const letters = name.trim().split(/\s+/).slice(0, size > 44 ? 2 : 1).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
  return (
    <View style={{ width: size, height: size, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.display, fontSize: size * 0.4, color: colors.brun }}>{letters}</Text>
    </View>
  );
}

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }} accessibilityLabel={`${value} étoile${value > 1 ? 's' : ''} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" size={size} filled={i <= value} color={i <= value ? A.amber : A.kbd} />
      ))}
    </View>
  );
}

/* ---------- Champs ---------- */
export function SearchBox({ value, onChange, placeholder, width = 240, label }: { value: string; onChange: (t: string) => void; placeholder: string; width?: number; label?: string }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.search, { width }, focus && styles.focus]}>
      <Icon name="search" size={17} color={colors.taupe} />
      <TextInput
        accessibilityLabel={label ?? placeholder}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.taupe}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={styles.searchInput}
      />
      {!!value && <IconButton icon="x" label="Effacer la recherche" onPress={() => onChange('')} size={36} tone="clear" />}
    </View>
  );
}

export function Field({ label, value, onChange, placeholder, multiline, error, secure, keyboard, max, autoFocus }: {
  label: string; value: string; onChange: (t: string) => void; placeholder?: string; multiline?: boolean; error?: boolean;
  secure?: boolean; keyboard?: 'phone-pad' | 'default'; max?: number; autoFocus?: boolean;
}) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={[T.label, { color: colors.brun }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.taupe}
        multiline={multiline}
        secureTextEntry={secure}
        keyboardType={keyboard}
        maxLength={max}
        autoFocus={autoFocus}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[styles.input, multiline && { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }, focus && styles.focus, error && { borderColor: colors.rouge }]}
      />
    </View>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }} aria-checked={checked} onPress={() => onChange(!checked)} style={styles.checkTouch}>
      <View style={[styles.check, checked && { backgroundColor: colors.orange, borderColor: colors.orange }]}>{checked && <Icon name="check" size={14} color={colors.brun} />}</View>
    </Pressable>
  );
}

/* ---------- Menus déroulants ---------- */
type Anchor = { x: number; y: number; w: number; h: number };

/** Menu ouvert sous son bouton, au-dessus de toute la page. */
export function Popover({ anchor, onClose, children, width, align = 'left' }: { anchor: Anchor | null; onClose: () => void; children: ReactNode; width?: number; align?: 'left' | 'right' }) {
  if (!anchor) return null;
  const w = width ?? Math.max(anchor.w, 220);
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Fermer le menu" style={StyleSheet.absoluteFill} onPress={onClose} />
      <View accessibilityRole="menu" style={[styles.menu, { top: anchor.y + anchor.h + 6, width: w }, align === 'left' ? { left: anchor.x } : { left: anchor.x + anchor.w - w }]}>
        <ScrollView style={{ maxHeight: 420 }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

export function useAnchor() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const open = () => ref.current?.measureInWindow((x, y, w, h) => setAnchor({ x, y, w, h }));
  return { ref, anchor, open, close: () => setAnchor(null) };
}

export function MenuItem({ label, onPress, selected, icon, danger, hint }: { label: string; onPress: () => void; selected?: boolean; icon?: IconName; danger?: boolean; hint?: string }) {
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ hovered }: { hovered?: boolean }) => [styles.menuItem, (hovered || selected) && { backgroundColor: A.field }]}>
      {icon && <Icon name={icon} size={17} color={danger ? colors.rougeFonce : colors.brun} />}
      <View style={{ flex: 1 }}>
        <Text style={[T.body, { fontSize: 14 }, danger && { color: colors.rougeFonce }]}>{label}</Text>
        {hint && <Text style={T.small}>{hint}</Text>}
      </View>
      {selected && <Icon name="check" size={16} color={colors.orangeFonce} />}
    </Pressable>
  );
}

/** Filtre « Commune  Toutes ⌄ ». */
export function Select<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  const { ref, anchor, open, close } = useAnchor();
  const current = options.find((o) => o.value === value)?.label ?? '';
  return (
    <>
      <Pressable ref={ref} accessibilityRole="button" accessibilityLabel={`${label} : ${current}`} onPress={open} style={styles.select}>
        <Text style={[T.small, { fontSize: 14 }]}>{label}</Text>
        <Text style={[T.body, { fontSize: 14 }]}>{current}</Text>
        <Icon name="chev-d" size={16} color={colors.brun} />
      </Pressable>
      <Popover anchor={anchor} onClose={close}>
        {options.map((o) => (
          <MenuItem key={o.value} label={o.label} selected={o.value === value} onPress={() => { onChange(o.value); close(); }} />
        ))}
      </Popover>
    </>
  );
}

/** Choix exclusif en pastilles (« 7 jours · 30 jours · 3 mois »). */
export function Segmented<V extends string | number>({ value, options, onChange, label }: { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.segmented}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(o.value)} style={[styles.segment, on && { backgroundColor: colors.brun }]}>
            <Text style={{ fontFamily: fonts.display, fontSize: 14, color: on ? colors.creme : colors.brunDoux }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Pastilles-filtres (« Tous · 38 »). */
export function Chips<V extends string>({ value, options, onChange, label }: { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.row10, { flexWrap: 'wrap' }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(o.value)} style={[styles.chip, on && { backgroundColor: colors.brun, borderColor: colors.brun }]}>
            <Text style={{ fontFamily: fonts.display, fontSize: 14, color: on ? colors.creme : colors.brun }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Onglets soulignés (« Vidéos 12 · Avis 7 · Signalements 4 »). */
export function Tabs<V extends string>({ value, tabs, onChange }: { value: V; tabs: { value: V; label: string; count?: number }[]; onChange: (v: V) => void }) {
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <Pressable key={t.value} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }} aria-selected={on} onPress={() => onChange(t.value)} style={[styles.tab, on && styles.tabOn]}>
            <Text style={{ fontFamily: fonts.display, fontSize: 16, color: on ? colors.brun : colors.brunDoux }}>{t.label}</Text>
            {t.count !== undefined && <CountBadge n={t.count} active={on} />}
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------- Tableau ---------- */
export type Column<R> = { key: string; label: string; flex?: number; width?: number; render: (row: R) => ReactNode };

export function Table<R>({ columns, rows, rowKey, onRowPress, rowLabel, selected, onSelect, highlight, loading }: {
  columns: Column<R>[]; rows: R[]; rowKey: (r: R) => string; onRowPress?: (r: R) => void; rowLabel?: (r: R) => string;
  selected?: Set<string>; onSelect?: (key: string, on: boolean) => void; highlight?: (r: R) => boolean; loading?: boolean;
}) {
  const cell = (c: Column<R>): ViewStyle => (c.width ? { width: c.width } : { flex: c.flex ?? 1 });
  return (
    <View style={styles.table}>
      <View style={[styles.tr, styles.thead]}>
        {onSelect && <View style={{ width: 48 }} />}
        {columns.map((c) => (
          <View key={c.key} style={[cell(c), styles.td]}>
            <Text style={T.th} numberOfLines={1}>
              {c.label}
            </Text>
          </View>
        ))}
      </View>
      {loading
        ? Array.from({ length: 7 }, (_, i) => (
            <View key={i} style={styles.tr} accessibilityLabel="Chargement">
              {onSelect && <View style={{ width: 48 }}><Bone w={22} h={22} /></View>}
              {columns.map((c, j) => (
                <View key={c.key} style={[cell(c), styles.td, { flexDirection: 'row', gap: 10, alignItems: 'center' }]}>
                  {j === 0 && onSelect && <Bone w={36} h={36} />}
                  <Bone w={j === 0 ? 150 : 70} />
                </View>
              ))}
            </View>
          ))
        : rows.map((r) => {
            const key = rowKey(r);
            const on = selected?.has(key) ?? false;
            const body = columns.map((c) => (
              <View key={c.key} style={[cell(c), styles.td]}>
                {c.render(r)}
              </View>
            ));
            return (
              <View key={key} style={[styles.tr, (on || highlight?.(r)) && { backgroundColor: '#FFF1E8' }]}>
                {onSelect && (
                  <View style={{ width: 48 }}>
                    <Checkbox checked={on} onChange={(v) => onSelect(key, v)} label={`Sélectionner ${rowLabel?.(r) ?? key}`} />
                  </View>
                )}
                {onRowPress ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={rowLabel?.(r) ?? key} onPress={() => onRowPress(r)} style={({ hovered }: { hovered?: boolean }) => [styles.rowPress, hovered && { backgroundColor: 'rgba(249,106,27,0.05)' }]}>
                    {body}
                  </Pressable>
                ) : (
                  body
                )}
              </View>
            );
          })}
    </View>
  );
}

export function Bone({ w, h = 14 }: { w: number | `${number}%`; h?: number }) {
  return <View style={{ width: w, height: h, borderRadius: h > 20 ? 10 : 99, backgroundColor: A.soft }} />;
}

export function Pagination({ page, pages, onPage, summary }: { page: number; pages: number; onPage: (p: number) => void; summary: string }) {
  const around = Array.from({ length: pages }, (_, i) => i + 1).filter((p) => pages <= 5 || Math.abs(p - page) <= 1 || p === 1 || p === pages);
  return (
    <View style={styles.rowBetween}>
      <Text style={[T.body, { fontSize: 14, color: colors.brunDoux }]}>{summary}</Text>
      {pages > 1 && (
        <View style={styles.row10}>
          <IconButton icon="chev-l" label="Page précédente" disabled={page <= 1} onPress={() => onPage(page - 1)} />
          {around.map((p) => (
            <Pressable key={p} accessibilityRole="button" accessibilityLabel={`Page ${p}`} accessibilityState={{ selected: p === page }} onPress={() => onPage(p)} style={[styles.pageBtn, p === page && { backgroundColor: colors.brun }]}>
              <Text style={{ fontFamily: fonts.display, fontSize: 15, color: p === page ? colors.creme : colors.brun }}>{p}</Text>
            </Pressable>
          ))}
          <IconButton icon="chev-r" label="Page suivante" disabled={page >= pages} onPress={() => onPage(page + 1)} />
        </View>
      )}
    </View>
  );
}

/* ---------- Chiffres ---------- */
export function Kpi({ label, value, delta, source, onPress, dark }: { label: string; value: string; delta?: string | null; source: string; onPress?: () => void; dark?: boolean }) {
  const content = (
    <>
      <Text style={[T.label, dark && { color: A.border }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: dark ? colors.creme : colors.brun }}>{value}</Text>
        {!!delta && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Icon name="up" size={13} color={delta.startsWith('-') ? colors.rouge : A.greenFg} />
            <Text style={{ fontFamily: fonts.textBold, fontSize: 13, color: delta.startsWith('-') ? colors.rougeFonce : A.greenFg }}>{delta.replace(/^\+/, '+').replace(/^-/, '−')}</Text>
          </View>
        )}
      </View>
      <Text style={[T.small, { fontSize: 12 }, dark && { color: A.border }]}>{source}</Text>
    </>
  );
  const style = [styles.kpi, dark && { backgroundColor: colors.brun, borderColor: colors.brun }];
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} : ${value}`} onPress={onPress} style={style}>
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}

/* ---------- États ---------- */
export function Empty({ mood = 'triste', title, text, children }: { mood?: Mood; title: string; text: string; children?: ReactNode }) {
  return (
    <View style={[styles.card, styles.empty]}>
      <Mascot mood={mood} size={150} />
      <Text accessibilityRole="header" style={[T.h1, { fontSize: 26, textAlign: 'center' }]}>
        {title}
      </Text>
      <Text style={[T.body, { color: colors.brunDoux, textAlign: 'center', maxWidth: 440, lineHeight: 24 }]}>{text}</Text>
      {children && <View style={[styles.row10, { marginTop: 8 }]}>{children}</View>}
    </View>
  );
}

/** 16 · Erreur de chargement. */
export function Failed({ error, onRetry, onStatus }: { error: { message: string; code: string }; onRetry: () => void; onStatus?: () => void }) {
  return (
    <Empty title="Impossible de charger les données." text={`${error.message} Code : ${error.code}`}>
      <Button label="Réessayer" icon="refresh" kind="primary" onPress={onRetry} />
      {onStatus && <Button label="Voir l’état du service" icon="info" onPress={onStatus} />}
    </Empty>
  );
}

/* ---------- Fenêtres ---------- */
export function Dialog({ visible, onClose, icon, tone = 'red', title, text, children, actions }: {
  visible: boolean; onClose: () => void; icon?: IconName; tone?: 'red' | 'orange'; title: string; text?: string; children?: ReactNode; actions: ReactNode;
}) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityLabel="Fermer" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityRole="alert" aria-modal style={styles.dialog}>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            {icon && (
              <View style={[styles.dialogIcon, { backgroundColor: tone === 'red' ? A.redBg : A.orangeBg }]}>
                <Icon name={icon} size={24} color={tone === 'red' ? colors.rougeFonce : colors.orangeFonce} />
              </View>
            )}
            <View style={{ flex: 1, gap: 8 }}>
              <Text accessibilityRole="header" style={[T.h1, { fontSize: 26 }]}>
                {title}
              </Text>
              {text && <Text style={[T.body, { color: colors.brunDoux, lineHeight: 24 }]}>{text}</Text>}
            </View>
          </View>
          {children}
          <View style={[styles.row10, { justifyContent: 'flex-end' }]}>{actions}</View>
        </View>
      </View>
    </Modal>
  );
}

export type ReasonRequest = {
  title: string;
  text?: string;
  label: string;
  confirm: string;
  /** Motifs proposés en un clic. */
  presets?: string[];
  tone?: 'red' | 'orange';
  icon?: IconName;
  min?: number;
  placeholder?: string;
  run: (reason: string) => Promise<void>;
};

/** Demande un motif (refus, suspension, message « Avertir »…) puis lance l'action. */
export function ReasonDialog({ request, onClose }: { request: ReasonRequest | null; onClose: () => void }) {
  // Une demande = un formulaire neuf.
  return request ? <ReasonForm request={request} onClose={onClose} /> : null;
}

function ReasonForm({ request, onClose }: { request: ReasonRequest; onClose: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = text.trim().length >= (request.min ?? 2);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await request.run(text.trim());
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      visible
      onClose={onClose}
      icon={request.icon ?? 'msg'}
      tone={request.tone ?? 'orange'}
      title={request.title}
      text={request.text}
      actions={
        <>
          <Button label="Annuler" onPress={onClose} />
          <Button label={request.confirm} kind={request.tone === 'red' ? 'dangerFill' : 'primary'} disabled={!ok} busy={busy} onPress={submit} />
        </>
      }>
      {!!request.presets?.length && (
        <View style={[styles.row10, { flexWrap: 'wrap' }]}>
          {request.presets.map((p) => (
            <Pressable key={p} accessibilityRole="button" accessibilityLabel={p} onPress={() => setText(p)} style={[styles.chip, text === p && { backgroundColor: colors.brun, borderColor: colors.brun }]}>
              <Text style={{ fontFamily: fonts.textBold, fontSize: 14, color: text === p ? colors.creme : colors.brun }}>{p}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Field label={request.label} value={text} onChange={setText} placeholder={request.placeholder} multiline max={300} autoFocus />
      {error && <Text style={[T.body, { color: colors.rougeFonce }]}>{error}</Text>}
    </Dialog>
  );
}

/** 17 · Suppression définitive : il faut écrire SUPPRIMER. */
export function DeleteDialog({ title, text, onClose, run }: { title: string; text: string; onClose: () => void; run: () => Promise<void> }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await run();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Dialog
      visible
      onClose={onClose}
      icon="trash"
      title={title}
      text={text}
      actions={
        <>
          <Button label="Annuler" onPress={onClose} />
          <Button label="Supprimer définitivement" icon="trash" kind="dangerFill" disabled={typed.trim().toUpperCase() !== 'SUPPRIMER'} busy={busy} onPress={submit} />
        </>
      }>
      <Field label="Écris SUPPRIMER pour confirmer" value={typed} onChange={setTyped} placeholder="SUPPRIMER" error autoFocus />
      {error && <Text style={[T.body, { color: colors.rougeFonce }]}>{error}</Text>}
    </Dialog>
  );
}

/* ---------- 19 · Notification de succès ---------- */
export type Notice = { title: string; text: string } | null;

export function useNotice() {
  const [notice, setNotice] = useState<Notice>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = (title: string, text: string) => {
    clearTimeout(timer.current);
    setNotice({ title, text });
    timer.current = setTimeout(() => setNotice(null), 6000);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { notice, show, hide: () => setNotice(null) };
}

export function SuccessToast({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  if (!notice) return null;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.toast}>
      <View style={styles.toastPig}>
        <Mascot mood="content" size={46} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 17, color: colors.creme }}>{notice.title}</Text>
        <Text style={{ fontFamily: fonts.textSemi, fontSize: 14, color: A.border }}>{notice.text}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Fermer la notification" onPress={onClose} style={styles.toastClose}>
        <Icon name="x" size={18} color={colors.creme} />
      </Pressable>
    </View>
  );
}

export function ErrorLine({ text }: { text: string | null }) {
  return text ? <Text style={[T.body, { color: colors.rougeFonce } as TextStyle]}>{text}</Text> : null;
}

// Le contour du navigateur est remplacé par la bordure orange du champ.
const NO_OUTLINE = Platform.select({ web: { outlineStyle: 'none' } as object, default: {} });

export const styles = StyleSheet.create({
  pageHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' },
  row10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  card: { backgroundColor: colors.blanc, borderWidth: 1, borderColor: A.line, borderRadius: 20, padding: 20, boxShadow: A.shadow },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, paddingHorizontal: 18, borderRadius: 999, borderWidth: 2, alignSelf: 'flex-start', cursor: 'pointer' },
  btnText: { fontFamily: fonts.display, fontSize: 15 },
  kbd: { borderWidth: 1, borderColor: A.kbd, backgroundColor: colors.blanc, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 0 },
  kbdText: { fontFamily: fonts.textBold, fontSize: 12, color: colors.brun },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, alignSelf: 'flex-start' },
  pillText: { fontFamily: fonts.textBold, fontSize: 13 },
  dot: { width: 7, height: 7, borderRadius: 99 },
  count: { borderRadius: 99, paddingHorizontal: 8, paddingVertical: 1, minWidth: 22, alignItems: 'center' },
  countText: { fontFamily: fonts.textBold, fontSize: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 99, borderWidth: 2, borderColor: A.border, backgroundColor: colors.blanc, paddingLeft: 14, paddingRight: 6 },
  searchInput: { flex: 1, minWidth: 0, height: 40, fontFamily: fonts.textSemi, fontSize: 14, color: colors.brun, ...NO_OUTLINE } as TextStyle,
  focus: { borderColor: colors.orange, boxShadow: '0px 0px 0px 4px rgba(249,106,27,0.15)' },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 2, borderColor: A.border, backgroundColor: colors.blanc, paddingHorizontal: 14, fontFamily: fonts.textSemi, fontSize: 16, color: colors.brun, ...NO_OUTLINE } as TextStyle,
  checkTouch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#B5A590', backgroundColor: colors.blanc, alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', backgroundColor: colors.blanc, borderRadius: 16, borderWidth: 1, borderColor: A.line, paddingVertical: 6, boxShadow: '0px 12px 30px rgba(58,26,20,0.18)' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 14, paddingVertical: 6 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 99, borderWidth: 2, borderColor: A.border, backgroundColor: colors.blanc, paddingHorizontal: 16 },
  segmented: { flexDirection: 'row', backgroundColor: A.soft, borderRadius: 99, padding: 4 },
  segment: { minHeight: 44, paddingHorizontal: 16, borderRadius: 99, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 99, borderWidth: 2, borderColor: A.border, backgroundColor: colors.blanc, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', borderBottomWidth: 2, borderBottomColor: A.border, gap: 8 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 18, marginBottom: -2, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: colors.orange },
  table: { backgroundColor: colors.blanc, borderWidth: 1, borderColor: A.line, borderRadius: 20, overflow: 'hidden', boxShadow: A.shadow },
  thead: { backgroundColor: A.field, minHeight: 46 },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderBottomWidth: 1, borderBottomColor: A.line, paddingHorizontal: 16 },
  td: { paddingHorizontal: 8, justifyContent: 'center' },
  rowPress: { flex: 1, flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', minHeight: 55, cursor: 'pointer' },
  pageBtn: { width: 44, height: 44, borderRadius: 99, alignItems: 'center', justifyContent: 'center' },
  kpi: { flex: 1, minWidth: 0, backgroundColor: colors.blanc, borderWidth: 1, borderColor: A.line, borderRadius: 20, padding: 20, gap: 4, boxShadow: A.shadow },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 48 },
  backdrop: { flex: 1, backgroundColor: 'rgba(58,26,20,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: 520, maxWidth: '100%', backgroundColor: colors.blanc, borderRadius: 24, padding: 28, gap: 18, boxShadow: '0px 24px 60px rgba(58,26,20,0.3)' },
  dialogIcon: { width: 52, height: 52, borderRadius: 99, alignItems: 'center', justifyContent: 'center' },
  toast: { position: 'fixed' as 'absolute', right: 28, bottom: 28, width: 572, maxWidth: '90%', flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.brun, borderRadius: 18, padding: 12, paddingRight: 8, boxShadow: '0px 16px 40px rgba(58,26,20,0.35)' },
  toastPig: { width: 56, height: 56, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  toastClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
