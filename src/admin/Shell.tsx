/** Cadre des pages : barre latérale, barre du haut (recherche globale, éléments à traiter, compte). */
import { Href, router, usePathname } from 'expo-router';
import { ComponentRef, ReactNode, useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TextStyle, View } from 'react-native';
import { Icon, IconName } from '@/ui/Icon';
import { colors, fonts } from '@/ui/theme';
import { ROLE_NAMES, SearchResult, Todo } from './api';
import { initials, num } from './format';
import { useAdmin } from './session';
import { A, Kbd, MenuItem, Popover, T, useAnchor } from './ui';

const NAV: { label: string; icon: IconName; path: string; badge?: (t: Todo) => number }[] = [
  { label: 'Tableau de bord', icon: 'grid', path: '/admin' },
  { label: 'Restaurants', icon: 'home', path: '/admin/restaurants', badge: (t) => t.spots + t.identities },
  { label: 'Contenus', icon: 'video', path: '/admin/contenus', badge: (t) => t.videos + t.reviews + t.reports },
  { label: 'Utilisateurs', icon: 'users', path: '/admin/utilisateurs' },
  { label: 'Communes', icon: 'map', path: '/admin/communes' },
  { label: 'Paramètres', icon: 'sliders', path: '/admin/parametres' },
];

export const totalTodo = (t: Todo) => t.spots + t.identities + t.videos + t.reviews + t.reports;

const go = (path: string) => router.push(path as Href);

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { me, latency } = useAdmin();
  const todo = me?.todo;
  return (
    <View style={styles.root}>
      <View style={styles.aside}>
        <View style={styles.brand}>
          <PigLogo />
          <View>
            <Text style={styles.brandName}>
              Porc<Text style={{ color: colors.orangeClair }}>Hub</Text>
            </Text>
            <Text style={styles.brandSub}>ADMINISTRATION</Text>
          </View>
        </View>
        <View accessibilityRole="navigation" style={{ gap: 4 }}>
          {NAV.map((n) => {
            const on = n.path === '/admin' ? path === '/admin' : path.startsWith(n.path);
            const count = todo && n.badge ? n.badge(todo) : 0;
            return (
              <Pressable
                key={n.path}
                accessibilityRole="link"
                accessibilityLabel={n.label}
                accessibilityState={{ selected: on }}
                onPress={() => go(n.path)}
                style={({ hovered }: { hovered?: boolean }) => [styles.nav, on ? { backgroundColor: colors.orange } : hovered && { backgroundColor: 'rgba(251,247,239,0.08)' }]}>
                <Icon name={n.icon} size={20} color={on ? colors.brun : A.soft} />
                <Text style={[styles.navText, { color: on ? colors.brun : A.soft }]}>{n.label}</Text>
                {count > 0 && (
                  <View style={[styles.navBadge, on && { backgroundColor: colors.brun }]}>
                    <Text style={[styles.navBadgeText, on && { color: colors.creme }]}>{count}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
        <View style={{ flex: 1 }} />
        <View style={styles.health}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[styles.healthDot, latency === null && { backgroundColor: colors.rouge, boxShadow: '0px 0px 0px 4px rgba(184,64,42,0.3)' }]} />
            <Text style={styles.healthTitle}>{latency === null ? 'Serveur injoignable' : 'Service opérationnel'}</Text>
          </View>
          <Text style={styles.healthText}>
            {latency === null ? 'Nouvel essai dans une minute' : `Réponse du serveur : ${latency} ms`}
            {'\n'}
            {todo ? `À traiter : ${num(totalTodo(todo))}` : ''}
          </Text>
        </View>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <TopBar />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.main}>
          {children}
        </ScrollView>
      </View>
    </View>
  );
}

const LOGO = require('../../assets/images/icon.png');

/** Logo officiel de PorcHub (le même que l'icône de l'application). */
function PigLogo() {
  return <Image source={LOGO} accessibilityIgnoresInvertColors style={{ width: 44, height: 44, borderRadius: 12 }} />;
}

function TopBar() {
  const { me, signOut } = useAdmin();
  const { ref: bellRef, anchor: bellAnchor, open: openBell, close: closeBell } = useAnchor();
  const { ref: accountRef, anchor: accountAnchor, open: openAccount, close: closeAccount } = useAnchor();
  const todo = me?.todo;
  const items = todo
    ? [
        { label: 'Restaurants à valider', n: todo.spots, path: '/admin/restaurants?statut=pending' },
        { label: 'Changements de nom', n: todo.identities, path: '/admin/restaurants?statut=identity' },
        { label: 'Vidéos à modérer', n: todo.videos, path: '/admin/contenus?onglet=videos' },
        { label: 'Avis à vérifier', n: todo.reviews, path: '/admin/contenus?onglet=avis' },
        { label: 'Signalements', n: todo.reports, path: '/admin/contenus?onglet=signalements' },
      ]
    : [];
  const pending = items.filter((i) => i.n > 0);
  return (
    <View style={styles.top}>
      <GlobalSearch />
      <View style={{ flex: 1 }} />
      <Pressable ref={bellRef} accessibilityRole="button" accessibilityLabel={pending.length ? `À traiter : ${pending.length} rubriques` : 'Rien à traiter'} onPress={openBell} style={styles.bell}>
        <Icon name="bell" size={20} color={colors.brun} />
        {pending.length > 0 && <View style={styles.bellDot} />}
      </Pressable>
      <Popover anchor={bellAnchor} onClose={closeBell} width={320} align="right">
        {pending.length ? (
          pending.map((i) => <MenuItem key={i.label} label={`${i.label} · ${i.n}`} onPress={() => { closeBell(); go(i.path); }} />)
        ) : (
          <Text style={[T.body, { padding: 14 }]}>Tout est à jour.</Text>
        )}
      </Popover>
      <Pressable ref={accountRef} accessibilityRole="button" accessibilityLabel={`Compte : ${me?.name ?? ''}`} onPress={openAccount} style={styles.account}>
        <View style={styles.avatar}>
          <Text style={{ fontFamily: fonts.display, fontSize: 15, color: colors.brun }}>{initials(me?.name ?? '')}</Text>
        </View>
        <View>
          <Text style={{ fontFamily: fonts.textBold, fontSize: 14, color: colors.brun }}>{me?.name}</Text>
          <Text style={[T.small, { fontSize: 12 }]}>{me ? ROLE_NAMES[me.role] : ''}</Text>
        </View>
        <Icon name="chev-d" size={16} color={colors.brun} />
      </Pressable>
      <Popover anchor={accountAnchor} onClose={closeAccount} width={240} align="right">
        <MenuItem label="Paramètres" icon="sliders" onPress={() => { closeAccount(); go('/admin/parametres'); }} />
        <MenuItem label="Ouvrir l’application" icon="map" onPress={() => { closeAccount(); go('/accueil'); }} />
        <MenuItem label="Se déconnecter" icon="logout" danger onPress={() => { closeAccount(); signOut(); }} />
      </Popover>
    </View>
  );
}

function GlobalSearch() {
  const { api } = useAdmin();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const { ref: boxRef, anchor, open, close } = useAnchor();
  const [q, setQ] = useState('');
  // Résultat gardé avec sa recherche : une réponse ancienne n'est jamais montrée.
  const [answer, setAnswer] = useState<{ q: string; result: SearchResult } | null>(null);
  const [focus, setFocus] = useState(false);

  // « / » place le curseur dans la recherche, comme indiqué dans le champ.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(target?.tagName ?? '')) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) return;
    let alive = true;
    const timer = setTimeout(() => {
      api.search(text).then(
        (result) => {
          if (!alive) return;
          setAnswer({ q: text, result });
          open();
        },
        () => {},
      );
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, api]);

  const text = q.trim();
  const found = answer && answer.q === text && text.length >= 2 ? answer.result : null;
  const pick = (path: string) => {
    close();
    setQ('');
    go(path);
  };
  const none = found && !found.spots.length && !found.users.length && !found.reviews.length;
  return (
    <>
      <View ref={boxRef} style={[styles.globalSearch, focus && { borderColor: colors.orange }]}>
        <Icon name="search" size={18} color={colors.taupe} />
        <TextInput
          ref={input}
          accessibilityLabel="Rechercher un restaurant, un utilisateur, un avis"
          placeholder="Rechercher un restaurant, un utilisateur, un avis"
          placeholderTextColor={colors.taupe}
          value={q}
          onChangeText={setQ}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          style={styles.globalInput}
        />
        <Kbd label="/" />
      </View>
      <Popover anchor={found ? anchor : null} onClose={close}>
        {none && <Text style={[T.body, { padding: 14 }]}>Aucun résultat pour « {q.trim()} ».</Text>}
        {!!found?.spots.length && <Text style={styles.group}>Restaurants</Text>}
        {found?.spots.map((s) => <MenuItem key={s.id} icon="home" label={s.name} hint={s.commune} onPress={() => pick(`/admin/restaurants/${s.id}`)} />)}
        {!!found?.users.length && <Text style={styles.group}>Utilisateurs</Text>}
        {found?.users.map((u) => <MenuItem key={u.id} icon="user" label={u.name} onPress={() => pick(`/admin/utilisateurs/${u.id}`)} />)}
        {!!found?.reviews.length && <Text style={styles.group}>Avis</Text>}
        {found?.reviews.map((r) => <MenuItem key={r.id} icon="star" label={`« ${r.body} »`} hint={r.author} onPress={() => pick(`/admin/utilisateurs/${r.author_id}`)} />)}
      </Popover>
    </>
  );
}

// Le contour du navigateur est remplacé par la bordure orange du champ.
const NO_OUTLINE = Platform.select({ web: { outlineStyle: 'none' } as object, default: {} });

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: A.page, minHeight: '100%' as unknown as number },
  aside: { width: 248, backgroundColor: colors.brun, paddingVertical: 20, paddingHorizontal: 14 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingBottom: 22 },
  brandName: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, color: colors.creme },
  brandSub: { fontFamily: fonts.textBold, fontSize: 12, color: A.border, letterSpacing: 1.2, marginTop: 2 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 12, borderRadius: 14 },
  navText: { flex: 1, fontFamily: fonts.textSemi, fontSize: 15 },
  navBadge: { backgroundColor: colors.orange, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 1 },
  navBadgeText: { fontFamily: fonts.textBold, fontSize: 12, color: colors.brun },
  health: { borderTopWidth: 1, borderTopColor: 'rgba(251,247,239,0.2)', paddingTop: 14, paddingHorizontal: 8, gap: 6 },
  healthDot: { width: 10, height: 10, borderRadius: 99, backgroundColor: A.green, boxShadow: '0px 0px 0px 4px rgba(46,158,91,0.3)' },
  healthTitle: { fontFamily: fonts.textBold, fontSize: 14, color: colors.creme },
  healthText: { fontFamily: fonts.textSemi, fontSize: 13, lineHeight: 20, color: A.border },
  top: { height: 68, backgroundColor: colors.blanc, borderBottomWidth: 1, borderBottomColor: A.line, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 28 },
  globalSearch: { flex: 1, maxWidth: 520, flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, borderRadius: 99, backgroundColor: A.field, borderWidth: 2, borderColor: A.line, paddingHorizontal: 16 },
  globalInput: { flex: 1, minWidth: 0, height: 40, fontFamily: fonts.textSemi, fontSize: 14, color: colors.brun, ...NO_OUTLINE } as TextStyle,
  bell: { width: 44, height: 44, borderRadius: 99, borderWidth: 2, borderColor: A.border, alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', right: 6, top: 6, width: 12, height: 12, borderRadius: 99, backgroundColor: colors.orange, borderWidth: 2, borderColor: colors.blanc },
  account: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  avatar: { width: 40, height: 40, borderRadius: 99, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
  main: { paddingTop: 24, paddingHorizontal: 28, paddingBottom: 32, gap: 20 },
  group: { fontFamily: fonts.textBold, fontSize: 12, color: colors.taupe, letterSpacing: 1, textTransform: 'uppercase', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
});
