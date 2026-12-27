# R8 rules specific to Bruine (release build, see build.gradle).
#
# Nothing needs to be kept by hand for now:
# - PlaybackPlugin and the Capacitor plugins are kept by the rules that ship with Capacitor
#   (node_modules/@capacitor/android/capacitor/proguard-rules.pro);
# - MainActivity and PlaybackService are declared in the manifest, so they are always kept;
# - Capacitor's JavaScript bridge (@JavascriptInterface) is kept by proguard-android-optimize.txt.

# Line numbers in crash traces: the Play Console translates them back with the mapping file
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
