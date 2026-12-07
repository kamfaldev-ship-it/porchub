import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { distanceMeters, openStatus } from '@/data/logic';
import { createList, deleteList, FavList, favoriteCount, isDefaultList, listNameError, MAX_LIST_NAME, toggleFavorite } from '@/data/me';
import { Spot } from '@/data/spots';
import { SpotSheet } from '@/map/SpotSheet';
import { goTo, openTab } from '@/nav';
import { useMe } from '@/state/me';
import { useOrigin } from '@/state/search';
import { useSpots } from '@/state/spots';
import { useNow } from '@/state/useNow';
import { Btn } from '@/ui/Btn';
import { Icon } from '@/ui/Icon';
import { Loading } from '@/ui/Loading';
import { Mascot } from '@/ui/Mascot';
import { NameForm } from '@/ui/NameForm';
import { Sheet } from '@/ui/Sheet';
import { SheetHead } from '@/ui/SheetHead';
import { SpotItem } from '@/ui/SpotItem';
import { Tabbar, useTabbarSpace } from '@/ui/Tabbar';
import { colors, fonts } from '@/ui/theme';

export default function Favoris() {
  return useMe().ready ? <Listes /> : <Loading tab="Favoris" />;
}

const spotCount = (n: number) => `${n} ${n > 1 ? 'spots' : 'spot'}`;
const spotsAmong = (all: Spot[], list: FavList) => list.spotIds.map((id) => all.find((s) => s.id === id)).filter((s): s is Spot => !!s);

/** 15 · Favoris (et 21 · Favoris vide) */
function Listes() {
  const { me, apply } = useMe();
  const origin = useOrigin();
  const { spots: allSpots } = useSpots();
  const space = useTabbarSpace();
  const spotsOf = (l: FavList) => spotsAmong(allSpots, l);
  const now = useNow();
  const [chosen, setChosen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Spot | null>(null);

  const empty = favoriteCount(me) === 0 && me.lists.every((l) => isDefaultList(l.id));
  // À défaut de choix : la première liste qui contient quelque chose.
  const list = me.lists.find((l) => l.id === chosen) ?? me.lists.find((l) => l.spotIds.length) ?? me.lists[0];
  const spots = spotsOf(list);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.root}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Favoris</Text>
        {!empty && <Btn label="Nouvelle liste" icon="plus" kind="outline" size="sm" onPress={() => setCreating(true)} />}
      </View>

      {empty ? (
        <ScrollView contentContainerStyle={[styles.empty, { paddingBottom: space }]}>
          <Mascot mood="clin" size={200} live />
          <Text style={styles.emptyTitle}>Rien ici pour l’instant.</Text>
          <Text style={styles.emptyText}>Touche le cœur sur un spot pour le retrouver dans tes listes.</Text>
          <Btn label="Explorer la carte" icon="map" onPress={() => goTo('/accueil')} />
        </ScrollView>
      ) : (
        <>
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
              {me.lists.map((l) => {
                const on = l.id === list.id;
                return (
                  <Pressable
                    key={l.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Liste ${l.name}, ${spotCount(spotsOf(l).length)}`}
                    accessibilityState={{ selected: on }}
                    aria-selected={on}
                    onPress={() => { setChosen(l.id); setEditing(false); }}
                    style={[styles.card, on && styles.cardOn]}>
                    <Icon name={l.id === 'preferes' ? 'heart' : l.id === 'a-tester' ? 'pin' : 'list'} size={26} color={l.id === 'preferes' ? colors.orange : colors.orangeFonce} filled={l.id === 'preferes'} />
                    <View>
                      <Text numberOfLines={2} style={styles.cardName}>{l.name}</Text>
                      <Text style={styles.cardCount}>{spotCount(spotsOf(l).length)}</Text>
                    </View>
                  </Pressable>
                );
              })}
              <Pressable accessibilityRole="button" accessibilityLabel="Créer une liste" onPress={() => setCreating(true)} style={[styles.card, styles.create]}>
                <Icon name="plus" size={24} />
                <Text style={styles.createText}>Créer</Text>
              </Pressable>
            </ScrollView>
          </View>
          <View style={styles.listHead}>
            <Text style={styles.listName}>{list.name}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={editing ? 'Terminé' : 'Modifier'} onPress={() => { setChosen(list.id); setEditing(!editing); }} style={styles.edit}>
              <Text style={styles.editText}>{editing ? 'Terminé' : 'Modifier'}</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={[styles.spots, { paddingBottom: space }]}>
            {spots.map((s, i) => (
              <View key={s.id} style={{ gap: 6 }}>
                <SpotItem video index={i} spot={s} open={openStatus(s, now).open} distance={distanceMeters(origin, s)} onPress={() => setSelected(s)} />
                {editing && <Btn label={`Retirer ${s.name}`} kind="danger" size="sm" block onPress={() => apply((m) => toggleFavorite(m, list.id, s.id))} />}
              </View>
            ))}
            {spots.length === 0 && <Text style={styles.emptyText}>Cette liste est vide. Touche le cœur sur un spot pour l’y ajouter.</Text>}
            {editing && !isDefaultList(list.id) && (
              <Btn label="Supprimer cette liste" kind="danger" block onPress={() => { apply((m) => deleteList(m, list.id)); setChosen(null); setEditing(false); }} />
            )}
          </ScrollView>
        </>
      )}

      <Tabbar active="Favoris" onPress={(tab) => openTab(tab, 'Favoris')} />

      {creating && (
        <Sheet visible onClose={() => setCreating(false)}>
          <SheetHead title="Nouvelle liste" onClose={() => setCreating(false)} />
          <NameForm
            label="Nom de la liste"
            submit="Créer la liste"
            maxLength={MAX_LIST_NAME}
            check={(name) => listNameError(me, name)}
            onSubmit={(name) => {
              const id = `liste-${Date.now()}`;
              apply((m) => createList(m, id, name));
              setChosen(id);
              setEditing(false);
              setCreating(false);
            }}
          />
        </Sheet>
      )}
      <SpotSheet spot={selected} origin={origin} now={now} onClose={() => setSelected(null)} onFull={({ id }) => {
        setSelected(null);
        router.push({ pathname: '/spot/[id]', params: { id } });
      }} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.creme },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 12, minHeight: 60 },
  title: { fontFamily: fonts.display, fontSize: 30, color: colors.brun },
  cards: { gap: 12, padding: 16 },
  card: { width: 150, minHeight: 116, borderRadius: 24, backgroundColor: colors.blanc, borderWidth: 2, borderColor: colors.sable, padding: 14, justifyContent: 'space-between', gap: 8 },
  cardOn: { borderColor: colors.orange, boxShadow: '0px 6px 16px rgba(249,106,27,0.2)' },
  cardName: { fontFamily: fonts.display, fontSize: 19, lineHeight: 22, color: colors.brun },
  cardCount: { fontFamily: fonts.textSemi, fontSize: 14, color: colors.taupe },
  create: { backgroundColor: 'transparent', borderStyle: 'dashed', borderColor: '#B5A590', alignItems: 'center', justifyContent: 'center' },
  createText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.brun },
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingHorizontal: 20 },
  listName: { flex: 1, fontFamily: fonts.display, fontSize: 20, color: colors.brun },
  edit: { minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' },
  editText: { fontFamily: fonts.textBold, fontSize: 14, color: colors.orangeFonce },
  spots: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 12 },
  empty: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 32, paddingVertical: 16 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, color: colors.brun, textAlign: 'center' },
  emptyText: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24, color: colors.brunDoux, textAlign: 'center' },
});
