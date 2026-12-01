import { useState } from 'react';
import { Text } from 'react-native';
import { server } from '@/data/server';
import type { Identity, ManagedSpot } from '@/data/space';
import { MAX } from '@/data/vendor';
import { Btn } from '@/ui/Btn';
import { CommuneField } from '@/ui/CommuneField';
import { Field, Note } from '@/ui/VendorStep';
import { pageText, SpaceGate, useSend, VendorPage, vendorBack } from '@/ui/VendorPage';

export default function Coordonnees() {
  return <SpaceGate>{({ spot }) => <Identite spot={spot} />}</SpaceGate>;
}

/** Nom, commune et adresse : tout changement est revérifié avant d'être affiché. */
function Identite({ spot }: { spot: ManagedSpot }) {
  const start = spot.pendingIdentity ?? spot;
  const [value, setValue] = useState<Identity>({ name: start.name, commune: start.commune, address: start.address, landmark: start.landmark });
  const { busy, error, setError, send } = useSend();
  const leave = () => vendorBack('/vendeur/gestion/fiche');
  const edit = (patch: Partial<Identity>) => { setError(null); setValue((v) => ({ ...v, ...patch })); };
  const submit = () => {
    const clean = { name: value.name.trim(), commune: value.commune, address: value.address.trim(), landmark: value.landmark.trim() };
    if (clean.name.length < 2) return setError('Écris le nom de ton spot.');
    if (!clean.commune) return setError('Choisis ta commune.');
    if (clean.address.length < 3) return setError('Écris l’adresse : rue ou quartier.');
    void send(() => server().requestIdentity(clean), leave);
  };

  return (
    <VendorPage
      title="Nom et adresse"
      onBack={leave}
      footer={
        <>
          {error && <Text accessibilityRole="alert" style={pageText.error}>{error}</Text>}
          <Btn label={busy ? 'Envoi…' : 'Envoyer pour vérification'} block disabled={busy} onPress={submit} />
        </>
      }>
      <Note icon="shield">
        {spot.pendingIdentity
          ? 'Un changement est en cours de vérification. Les clients voient encore l’ancienne version. Remets les anciennes informations pour l’annuler.'
          : 'On vérifie chaque changement. En attendant, les clients voient toujours l’ancienne version.'}
      </Note>
      <Field label="Nom du spot" maxLength={MAX.name} value={value.name} onChangeText={(name) => edit({ name })} />
      <CommuneField value={value.commune} onChange={(commune) => edit({ commune })} />
      <Field label="Adresse" maxLength={MAX.address} value={value.address} onChangeText={(address) => edit({ address })} />
      <Field label="Repère (facultatif)" maxLength={MAX.landmark} value={value.landmark} onChangeText={(landmark) => edit({ landmark })} />
      <Text style={pageText.help}>Pour déplacer ton spot sur la carte, contacte le support.</Text>
    </VendorPage>
  );
}
