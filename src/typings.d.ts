// Les leçons sont des fichiers Markdown importés comme texte (voir "loader" dans angular.json).
declare module '*.md' {
  const content: string;
  export default content;
}
