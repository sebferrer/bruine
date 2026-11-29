# Tout est somme de sinusoïdes

En 1811, Joseph Fourier montre que n'importe quel signal peut se décomposer en une somme de sinusoïdes, chacune avec sa fréquence et son amplitude.

Le **spectre** d'un son, c'est la liste de ces sinusoïdes et de leur force. On le calcule avec la transformée de Fourier, et sur ordinateur avec sa version rapide, la **FFT**.

::demo fourier

Une note jouée par un instrument n'est jamais une sinusoïde seule. À la fréquence de base s'ajoutent des **harmoniques**, à 2, 3 ou 4 fois cette fréquence. Leur dosage fait qu'un la de violon ne sonne pas comme un la de flûte, même s'ils sont tous les deux à 440 Hz.

Le chemin inverse marche aussi : si on sait quel spectre on veut, on peut fabriquer le son qui va avec. C'est une des façons de faire du bruit coloré, la **mise en forme par FFT**.
