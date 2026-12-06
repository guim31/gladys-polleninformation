# Polleninformation

La charge pollinique et le risque allergique des lieux de votre choix, par l’API officielle du
**service autrichien d’information pollinique** (Österreichischer Polleninformationsdienst, membre
du réseau européen EAN, European Aeroallergen Network) : Autriche, Allemagne, Suisse et Suède.

> Intégration non officielle, non affiliée à Polleninformation, au service autrichien d’information
> pollinique ni à l’EAN. Développée sans clé d’API : vos retours sont les bienvenus. Le client suit
> la documentation du service et une vraie réponse enregistrée par un autre projet (Vienne, août
> 2026).

## Ce que vous obtenez

- Un appareil par lieu, nommé « Pollens — <lieu> », comme l’intégration Pollens.
- Pour chaque pollen du pays (ou ceux que vous suivez) : sa **charge de 0 à 4** aujourd’hui, et
  jusqu’à 3 jours de plus.
- Le **risque allergique de 0 à 10** du service pour les mêmes jours : un chiffre pour tous les
  pollens dans l’air, que le service fonde aussi sur les symptômes déclarés dans son journal
  pollinique (Pollentagebuch).
- Le **pollen dominant** : le pollen suivi dont la charge est la plus forte aujourd’hui.
- Un widget de tableau de bord, un déclencheur de scène « charge pollinique atteinte » et une action
  de scène qui lit la prévision en une phrase.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Une **clé d’API** personnelle, gratuite pour un usage non commercial : demandez-la avec le
  formulaire de
  [polleninformation.at](https://www.polleninformation.at/en/data-interface/request-an-api-key), en
  expliquant qu’elle sert à votre domotique. La clé arrive par e-mail.
- Un accès à Internet depuis Gladys (l’intégration appelle `www.polleninformation.at`).

## Configuration

Installez l’intégration (Intégrations → Installer depuis GitHub,
`https://github.com/guim31/gladys-polleninformation`), ouvrez son écran de configuration, remplissez-le
et enregistrez. Créez ensuite les appareils dans l’onglet **Découverte**.

### Réglages

| Réglage                  | Défaut                | Rôle                                                                        |
| ------------------------ | --------------------- | --------------------------------------------------------------------------- |
| Clé d’API                | —                     | La clé personnelle que le service vous a envoyée.                           |
| Lieux                    | —                     | Les endroits à surveiller, voir plus bas. 3 au plus.                        |
| Pays                     | Autriche              | Pays de la prévision, pour les lieux sans code pays propre.                 |
| Pollens suivis           | (vide)                | Vide : tous les pollens du pays. Vaut aussi pour le dominant et les scènes. |
| Jours par pollen         | Aujourd’hui et demain | Une fonctionnalité par pollen et par jour : 1 à 4 jours.                    |
| Fréquence de mise à jour | 4 heures              | Une requête par lieu ; de 3 à 12 heures.                                    |
| Langue                   | Français              | Noms des appareils et des fonctionnalités, textes des scènes.               |

Les noms des fonctionnalités sont fixés à la création de l’appareil : changez la langue avant de
créer les appareils.

### Lieux

Un lieu par ligne ou séparés par `;`, écrits `Nom: latitude, longitude`, avec un point comme
séparateur décimal. Ajoutez un code pays pour remplacer le pays de la configuration pour un lieu :

```
Wien: 48.21, 16.37; Salzburg: 47.80, 13.04; München: 48.14, 11.58, DE
```

La position, arrondie à deux décimales, identifie l’appareil : vous pouvez renommer un lieu, son
appareil et son historique restent. Le déplacer crée un autre appareil.

## Appareils

| Fonctionnalité                           | Type            | Valeurs |
| ---------------------------------------- | --------------- | ------- |
| Risque allergique global (demain…)       | compteur entier | 0–10    |
| Pollen dominant                          | texte           | nom     |
| Charge pollinique — `<pollen>` (demain…) | compteur entier | 0–4     |

L’échelle de charge du service : 0 nulle, 1 faible, 2 moyenne, 3 forte, 4 très forte. Gladys a un
type « risque », mais il ne nomme que 4 marches (0 à 3) : les échelles exactes du service sont
gardées, en compteurs entiers, pour que 4 veuille dire « très forte » et non « inconnu ».

Les pollens d’un appareil sont ceux que le service renvoie pour son pays (18 en Autriche, environ 8
en Allemagne) : quand un nouveau pollen apparaît dans la réponse, l’onglet Découverte propose de
mettre l’appareil à jour.

## Widget de tableau de bord

« Prévision pollinique » affiche, pour un lieu (par défaut le premier créé) : le risque allergique
du jour (en direct), le pollen dominant, un graphique du risque allergique heure par heure, les
pollens dans l’air avec leur charge aujourd’hui et demain, et un bouton vers le site. Le graphique
et le bouton se masquent dans les réglages du widget.

## Déclencheur de scène

**Charge pollinique atteinte** : une fois par jour, par pollen et par niveau, quand la charge d’un
pollen suivi atteint le niveau choisi, aujourd’hui ou dans la prévision de demain.

- Filtres : le lieu, les pollens (vide = tous), le niveau (1 à 4), le jour (aujourd’hui ou demain).
- Variables : lieu, pollen, charge (0–4) et une phrase prête pour une notification.

Une charge qui passe de 0 à 3 envoie les niveaux 1, 2 et 3 : « niveau 2 » se déclenche quel que
soit le saut. Le jour change à minuit dans le fuseau de Gladys. Ce qu’il apporte par rapport à une
condition sur l’appareil : plusieurs pollens dans un seul déclencheur, la prévision de demain, et un
événement par jour plutôt qu’un par mise à jour.

## Action de scène

**Lire la prévision pollinique** d’un lieu, aujourd’hui ou demain : risque allergique (0–10, -1 si
inconnu), charge pollinique maximale, pollen dominant et une phrase comme « Pollens — Wien,
aujourd’hui : risque allergique 8/10. Pollens : Alternaria 3/4, Armoise 2/4… ». L’action échoue (en
rouge) quand l’appareil n’est pas un lieu de l’intégration ou qu’aucune prévision n’est encore
connue.

## Exemples de scènes

- Chaque matin à 7 h, **Lire la prévision pollinique**, puis envoyer sa phrase par Telegram.
- **Charge pollinique atteinte** niveau 3, graminées, demain → notifier « prends ton
  antihistaminique ce soir ».
- Risque allergique au-dessus de 6 (condition sur l’appareil) → fermer les fenêtres de la chambre.

## Source des données, conditions et attribution

Données : **Österreichischer Polleninformationsdienst, www.polleninformation.at** (réseau EAN :
capteurs de pollens, modèles et journaux de symptômes du Pollentagebuch). Les conditions du
service :

- la clé est personnelle et gratuite pour un usage non commercial ; l’usage commercial est
  interdit ;
- environ une requête toutes les 4 heures suffit, et le service peut bloquer un usage
  disproportionné : l’intégration interroge toutes les 4 heures par défaut, jamais plus souvent
  que toutes les 3 heures, et seulement pour les lieux dont l’appareil existe (plus une requête pour un lieu encore sans prévision, pour l’onglet Découverte) ;
- l’origine des données est citée, comme les conditions le demandent pour les applications
  publiques (légende du widget).

Les pays acceptés par l’API sont AT, CH, DE, ES, FR, GB, IT, LV, LT, PL, SE, TR et UA, mais en 2026
seuls l’Autriche, l’Allemagne, la Suisse et la Suède renvoyaient des données.

## Comparaison avec les autres intégrations pollen

- **Pollens** (`prohand/gladys-pollen`) : modèle CAMS de Copernicus sur une grille de 11 km, toute
  l’Europe, sans clé. Polleninformation est la prévision officielle des stations EAN, avec un
  risque allergique qui s’appuie sur les symptômes déclarés : plus juste là où il couvre, mais
  limité à ses pays et avec une clé.
- **MeteoSwiss Pollen** (`William-De71/gladys-meteoswiss-pollen`) : les mesures horaires des
  stations suisses ; à préférer en Suisse.
- **DWD** (`LM1LC3N7/gladys-dwd`) : l’indice pollinique du service météo allemand par région ;
  Polleninformation donne une prévision à la position pour l’Allemagne et le risque allergique.

## Dépannage

- **« Polleninformation refuse la clé d’API »** : recopiez la clé depuis l’e-mail, enregistrez,
  puis lancez **Vérifier la clé**.
- **« Pas de données polliniques pour … »** : le service ne couvre pas ce pays ou cet endroit ;
  vérifiez le code pays du lieu.
- **« Refuse les requêtes trop fréquentes »** : le service a répondu 429 ; l’intégration attend une
  heure. Allongez l’intervalle ou réduisez le nombre de lieux.
- **Un pollen manque** : il n’est pas dans la réponse pour ce pays, ou il ne fait pas partie des
  pollens suivis.
- Journaux : `LOG_LEVEL=debug` montre chaque mise à jour ; la clé n’est jamais écrite.

## Limites

- Développée sans clé d’API : les requêtes et la lecture des réponses suivent la documentation et
  une vraie réponse, mais rien n’a tourné contre le service en ligne.
- Le code HTTP des erreurs n’est pas documenté : une mauvaise clé est reconnue à son message.
- Le service met à jour ses prévisions quelques fois par jour ; interroger plus souvent n’apporte
  rien.
- Les noms des pollens et moisissures viennent de l’intégration pour les 18 identifiants connus, du
  service pour les autres (dans la langue de la configuration quand le service l’a).
