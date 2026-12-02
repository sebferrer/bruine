import { CONTACT_EMAIL, LegalDoc } from './legal';
import { Localized } from './localized';

/**
 * Politique de confidentialité (page /privacy du site, à donner aussi à Google Play). Chaque phrase
 * décrit ce que fait vraiment l'appli : à relire quand une autorisation Android, l'hébergeur ou le
 * stockage changent (AndroidManifest.xml, store.service.ts, share-link.ts).
 */
export const PRIVACY: Localized<LegalDoc> = {
  en: {
    title: 'Privacy Policy',
    description: 'Privacy Policy of the Bruine app.',
    blocks: [
      {
        text: [
          'Bruine is a free app made by Kimida, a volunteer developer. It is provided at no cost and is intended for use as is.',
          'This page explains what happens to your data when you use the Bruine app for Android or the bruine.app website. Bruine does not collect any personal data.',
        ],
      },
      {
        heading: 'Information Collection and Use',
        text: [
          'Bruine does not collect, store or share any personal information. There is no account, no advertising and no analytics or tracking tool, in the app or on the website.',
          'The Android app does not have permission to access the Internet. The sound is computed on your device, and nothing you do in the app is sent anywhere.',
        ],
      },
      {
        heading: 'Data Stored on Your Device',
        text: [
          'Your settings, your favorites and the mixes you save stay on your device, in the app\'s own storage on Android or in your browser\'s local storage on the website. I have no access to them.',
          'You can export a backup of your mixes and favorites to a file, or export a sound as a WAV file. These files are created on your device, and you decide where to keep them and who to send them to.',
          'If backups are enabled on your Android device, the system may include the app\'s data in the backup of your own Google account. That backup is managed by Android and by you, not by Bruine.',
          'You are responsible for keeping your own data safe. Uninstalling the app or clearing your browser\'s data deletes it.',
        ],
      },
      {
        heading: 'Shared Links',
        text: [
          'When you share a sound, Bruine builds a link that contains the settings of that sound and the name you gave it. This information sits in the part of the link after the # sign, which browsers do not send to the server. Anyone who receives the link can read it, so choose a name you are happy to share.',
        ],
      },
      {
        heading: 'Microphone',
        text: [
          'The current version of Bruine does not use the microphone. The Android app declares the microphone permission for a future optional feature that would analyze a sound on your device. If that feature is added, the permission will only be requested when you open it, and the sound will be processed on your device without being recorded or sent anywhere.',
        ],
      },
      {
        heading: 'Website and Hosting',
        text: [
          'The bruine.app website uses no cookies. It is hosted by OVH, which, like any web host, keeps technical server logs (IP address, date, page requested) to run and secure the service. I do not use these logs to identify or track visitors.',
        ],
      },
      {
        heading: 'Third Parties',
        text: [
          'The app contains no third-party advertising or analytics code. It is distributed through Google Play, which has its own privacy policy.',
        ],
        links: [{ label: 'Google Privacy Policy', href: 'https://policies.google.com/privacy' }],
      },
      {
        heading: 'Children\'s Privacy',
        text: ['Bruine does not collect personal information from anyone, including children.'],
      },
      {
        heading: 'Changes to This Privacy Policy',
        text: [
          'I may update this Privacy Policy from time to time. Any change will be posted on this page.',
          'This policy is effective as of 2026-12-02.',
        ],
      },
      {
        heading: 'Contact',
        text: [`If you have any questions or suggestions about this Privacy Policy, you can contact me at ${CONTACT_EMAIL}.`],
      },
    ],
  },
  fr: {
    title: 'Politique de confidentialité',
    description: 'Politique de confidentialité de l\'appli Bruine.',
    blocks: [
      {
        text: [
          'Bruine est une appli gratuite faite par Kimida, un développeur bénévole. Elle est fournie sans frais et telle quelle.',
          'Cette page explique ce que deviennent vos données quand vous utilisez l\'appli Bruine pour Android ou le site bruine.app. Bruine ne collecte aucune donnée personnelle.',
        ],
      },
      {
        heading: 'Collecte et utilisation des informations',
        text: [
          'Bruine ne collecte, ne conserve et ne partage aucune information personnelle. Il n\'y a ni compte, ni publicité, ni outil de mesure d\'audience ou de suivi, dans l\'appli comme sur le site.',
          'L\'appli Android n\'a pas l\'autorisation d\'accéder à Internet. Le son est calculé sur votre appareil, et rien de ce que vous faites dans l\'appli n\'est envoyé où que ce soit.',
        ],
      },
      {
        heading: 'Données enregistrées sur votre appareil',
        text: [
          'Vos réglages, vos favoris et les mélanges que vous enregistrez restent sur votre appareil, dans l\'espace de stockage de l\'appli sur Android ou dans le stockage local de votre navigateur sur le site. Je n\'y ai pas accès.',
          'Vous pouvez exporter une sauvegarde de vos mélanges et de vos favoris dans un fichier, ou exporter un son en fichier WAV. Ces fichiers sont créés sur votre appareil, et c\'est vous qui décidez où les garder et à qui les envoyer.',
          'Si la sauvegarde est activée sur votre appareil Android, le système peut inclure les données de l\'appli dans la sauvegarde de votre propre compte Google. Cette sauvegarde est gérée par Android et par vous, pas par Bruine.',
          'Vous êtes responsable de la conservation de vos données. Désinstaller l\'appli ou effacer les données de votre navigateur les supprime.',
        ],
      },
      {
        heading: 'Liens de partage',
        text: [
          'Quand vous partagez un son, Bruine fabrique un lien qui contient les réglages de ce son et le nom que vous lui avez donné. Ces informations se trouvent dans la partie du lien située après le signe #, que les navigateurs n\'envoient pas au serveur. Toute personne qui reçoit le lien peut les lire, donc choisissez un nom que vous acceptez de partager.',
        ],
      },
      {
        heading: 'Microphone',
        text: [
          'La version actuelle de Bruine n\'utilise pas le microphone. L\'appli Android déclare l\'autorisation du microphone pour une future fonction facultative, qui analyserait un son sur votre appareil. Si cette fonction est ajoutée, l\'autorisation ne sera demandée qu\'au moment de l\'ouvrir, et le son sera traité sur votre appareil, sans être enregistré ni envoyé où que ce soit.',
        ],
      },
      {
        heading: 'Site web et hébergement',
        text: [
          'Le site bruine.app n\'utilise aucun cookie. Il est hébergé par OVH qui, comme tout hébergeur, conserve des journaux techniques (adresse IP, date, page demandée) pour faire fonctionner et sécuriser le service. Je n\'utilise pas ces journaux pour identifier ou suivre les visiteurs.',
        ],
      },
      {
        heading: 'Services tiers',
        text: [
          'L\'appli ne contient aucun code tiers de publicité ou de mesure d\'audience. Elle est distribuée par Google Play, qui applique sa propre politique de confidentialité.',
        ],
        links: [{ label: 'Règles de confidentialité de Google', href: 'https://policies.google.com/privacy' }],
      },
      {
        heading: 'Enfants',
        text: ['Bruine ne collecte d\'informations personnelles auprès de personne, enfants compris.'],
      },
      {
        heading: 'Modifications de cette politique',
        text: [
          'Je peux mettre à jour cette politique de confidentialité de temps en temps. Tout changement sera publié sur cette page.',
          'Cette politique est en vigueur depuis le 2 décembre 2026.',
        ],
      },
      {
        heading: 'Contact',
        text: [`Pour toute question ou suggestion à propos de cette politique de confidentialité, vous pouvez m'écrire à ${CONTACT_EMAIL}.`],
      },
    ],
  },
};
