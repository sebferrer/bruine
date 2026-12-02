# Règles R8 propres à Bruine (build release, voir build.gradle).
#
# Rien à garder à la main pour l'instant :
# - PlaybackPlugin et les plugins Capacitor sont gardés par les règles fournies avec Capacitor
#   (node_modules/@capacitor/android/capacitor/proguard-rules.pro) ;
# - MainActivity et PlaybackService sont déclarés dans le manifeste, donc gardés d'office ;
# - le pont JavaScript de Capacitor (@JavascriptInterface) est gardé par proguard-android-optimize.txt.

# Numéros de ligne dans les traces de plantage : la Play Console les retraduit avec le fichier de correspondance
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
