import { CONTACT_EMAIL, LegalDoc } from './legal';
import { Localized } from './localized';

/**
 * Conditions d'utilisation (page /terms-conditions du site). Même plan que celles de Life Notes, sans
 * ce qui ne concerne pas Bruine (services payants, connexion Internet, services tiers dans l'appli).
 */
export const TERMS: Localized<LegalDoc> = {
  en: {
    title: 'Terms & Conditions',
    description: 'Terms and Conditions of the Bruine app.',
    blocks: [
      {
        text: [
          'By downloading or using the Bruine app, or by using the bruine.app website, you agree to these terms. Please read them before using the app.',
          'Bruine is free, with no paid version, no subscription and no advertising. It is made by a volunteer and provided as is, without any warranty.',
        ],
      },
      {
        heading: 'Using the App',
        text: [
          'Bruine produces sound. Listen at a comfortable volume, especially over long periods and with headphones. The app caps its output level, but it cannot know how loud your device or your speakers are, so the listening volume remains your responsibility.',
          'Bruine is not a medical device. It does not diagnose, treat or prevent any condition, and it does not replace advice from a health professional. Near a baby or a child, keep the volume low and the device away from the bed.',
          'Do not use the app when covering the sounds around you could put you or other people in danger, for example while driving.',
        ],
      },
      {
        heading: 'Your Data',
        text: [
          'Your mixes, favorites and settings are stored on your device only. You are responsible for backing them up, for example with the backup file offered in the settings. I cannot recover data lost after a device failure, an uninstallation or the clearing of your browser\'s data.',
        ],
      },
      {
        heading: 'Playback and Battery',
        text: [
          'Playing sound for hours uses battery. Some phones stop background apps to save power, which can cut the sound during the night. I cannot guarantee uninterrupted playback on every device, and I am not responsible if your device runs out of battery.',
        ],
      },
      {
        heading: 'Intellectual Property',
        text: [
          'The Bruine name, its logo and the app itself belong to their author. The sounds and files you create with Bruine are yours, and you can do what you want with them.',
        ],
      },
      {
        heading: 'Third-Party Services',
        text: ['The app is distributed through Google Play, whose own terms apply to the download and installation.'],
        links: [{ label: 'Google Terms of Service', href: 'https://policies.google.com/terms' }],
      },
      {
        heading: 'Updates and Availability',
        text: [
          'I may update the app from time to time, for example to keep it working with new versions of Android. I do not promise that it will always be updated, or that it will work on every device. I may also stop providing the app or the website at any time, without notice.',
        ],
      },
      {
        heading: 'Limitation of Liability',
        text: [
          'To the extent permitted by law, I accept no liability for any loss or damage, direct or indirect, resulting from the use of the app or the website, or from being unable to use them.',
        ],
      },
      {
        heading: 'Changes to These Terms and Conditions',
        text: [
          'I may update these Terms and Conditions from time to time. Any change will be posted on this page.',
          'These terms and conditions are effective as of 2026-12-02.',
        ],
      },
      {
        heading: 'Contact',
        text: [`If you have any questions about these Terms and Conditions, you can contact me at ${CONTACT_EMAIL}.`],
      },
    ],
  },
  fr: {
    title: 'Conditions d\'utilisation',
    description: 'Conditions d\'utilisation de l\'appli Bruine.',
    blocks: [
      {
        text: [
          'En téléchargeant ou en utilisant l\'appli Bruine, ou en utilisant le site bruine.app, vous acceptez ces conditions. Merci de les lire avant d\'utiliser l\'appli.',
          'Bruine est gratuite, sans version payante, sans abonnement et sans publicité. Elle est faite par un bénévole et fournie telle quelle, sans aucune garantie.',
        ],
      },
      {
        heading: 'Utilisation de l\'appli',
        text: [
          'Bruine produit du son. Écoutez à un volume confortable, surtout pendant de longues durées et au casque. L\'appli plafonne son niveau de sortie, mais elle ne peut pas connaître le volume réel de votre appareil ou de vos enceintes, donc le volume d\'écoute reste sous votre responsabilité.',
          'Bruine n\'est pas un dispositif médical. Elle ne diagnostique, ne traite et ne prévient aucune maladie, et ne remplace pas l\'avis d\'un professionnel de santé. Près d\'un bébé ou d\'un enfant, gardez un volume bas et placez l\'appareil à distance du lit.',
          'N\'utilisez pas l\'appli quand le fait de couvrir les sons qui vous entourent peut vous mettre en danger ou mettre en danger d\'autres personnes, par exemple en conduisant.',
        ],
      },
      {
        heading: 'Vos données',
        text: [
          'Vos mélanges, vos favoris et vos réglages sont enregistrés sur votre appareil uniquement. Vous êtes responsable de leur sauvegarde, par exemple avec le fichier de sauvegarde proposé dans les réglages. Je ne peux pas récupérer des données perdues après une panne, une désinstallation ou l\'effacement des données de votre navigateur.',
        ],
      },
      {
        heading: 'Lecture et batterie',
        text: [
          'Jouer du son pendant des heures consomme de la batterie. Certains téléphones arrêtent les applis en arrière-plan pour économiser l\'énergie, ce qui peut couper le son pendant la nuit. Je ne peux pas garantir une lecture sans interruption sur tous les appareils, et je ne suis pas responsable si votre appareil n\'a plus de batterie.',
        ],
      },
      {
        heading: 'Propriété intellectuelle',
        text: [
          'Le nom Bruine, son logo et l\'appli elle-même appartiennent à leur auteur. Les sons et les fichiers que vous créez avec Bruine sont à vous, et vous pouvez en faire ce que vous voulez.',
        ],
      },
      {
        heading: 'Services tiers',
        text: ['L\'appli est distribuée par Google Play, dont les conditions s\'appliquent au téléchargement et à l\'installation.'],
        links: [{ label: 'Conditions d\'utilisation de Google', href: 'https://policies.google.com/terms' }],
      },
      {
        heading: 'Mises à jour et disponibilité',
        text: [
          'Je peux mettre à jour l\'appli de temps en temps, par exemple pour qu\'elle continue de fonctionner avec les nouvelles versions d\'Android. Je ne promets pas qu\'elle sera toujours mise à jour, ni qu\'elle fonctionnera sur tous les appareils. Je peux aussi arrêter de proposer l\'appli ou le site à tout moment, sans préavis.',
        ],
      },
      {
        heading: 'Limitation de responsabilité',
        text: [
          'Dans la limite de ce que permet la loi, je décline toute responsabilité pour les pertes ou les dommages, directs ou indirects, liés à l\'utilisation de l\'appli ou du site, ou à l\'impossibilité de les utiliser.',
        ],
      },
      {
        heading: 'Modifications de ces conditions',
        text: [
          'Je peux mettre à jour ces conditions d\'utilisation de temps en temps. Tout changement sera publié sur cette page.',
          'Ces conditions sont en vigueur depuis le 2 décembre 2026.',
        ],
      },
      {
        heading: 'Contact',
        text: [`Pour toute question à propos de ces conditions, vous pouvez m'écrire à ${CONTACT_EMAIL}.`],
      },
    ],
  },
};
