import { SUPPORT } from '@/data/support';
import { TextPage } from '@/ui/TextPage';

export default function Aide() {
  return (
    <TextPage
      title="Aide"
      sections={[
        { heading: 'Trouver un spot', body: 'Utilise la carte, la liste ou la recherche. Les filtres s’appliquent à la carte et à la liste.' },
        { heading: 'Garder un spot', body: 'Ouvre un spot et touche le cœur, puis choisis une ou plusieurs listes. Aucun compte n’est nécessaire.' },
        { heading: 'Mot de passe oublié', body: 'Pour l’instant, il ne peut pas être récupéré par SMS. Garde-le bien.' },
        { heading: 'Écrire un avis', body: 'Il faut te connecter avec ton numéro de téléphone. Tu peux modifier ou supprimer ton avis depuis « Mes avis ».' },
        { heading: 'Signaler un contenu', body: 'Chaque avis et chaque spot peuvent être signalés. Tu peux aussi bloquer l’auteur d’un avis.' },
        { heading: 'Supprimer ton compte', body: 'Dans le profil, touche « Supprimer mon compte ».' },
        { heading: 'Nous contacter', body: `Écris-nous à ${SUPPORT.email}. On te répond en français.` },
      ]}
    />
  );
}
