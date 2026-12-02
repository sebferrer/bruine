/**
 * Fiche de l'appli sur Google Play, vers laquelle mène « Obtenir l'appli ». Ce qui suit « id= » est
 * l'identifiant Android de l'appli (applicationId, android/app/build.gradle) : un test vérifie que les
 * deux sont identiques. Avec null, le bouton annonce à la place que l'appli arrive bientôt.
 */
export const PLAY_STORE_URL: string | null = 'https://play.google.com/store/apps/details?id=app.bruine';
