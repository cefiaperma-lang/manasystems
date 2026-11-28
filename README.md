# ManaSystems – Cefia Sécurité

Plateforme d'exploitation de Cefia Sécurité : version web pour le bureau, et application Android (APK) pour les agents.

- **Base de données** : Supabase (gratuit au démarrage, hébergement en Europe).
- **Site web et APK** : construits automatiquement par GitHub, à chaque modification.
- **Coût de départ** : 0 €. Supabase passe à environ 25 $ par mois si le volume grandit (offre « Pro »).

Durée de l'installation : environ 45 minutes, une seule fois.

---

## Étape 1 – Créer la base de données (Supabase)

1. Allez sur **supabase.com**, puis cliquez sur **Start your project** et créez un compte.
2. Cliquez sur **New project** :
   - Name : `manasystems`
   - Database Password : cliquez sur **Generate a password** et gardez-le précieusement.
   - Region : **West EU (Paris)**.
3. Attendez environ 2 minutes que le projet soit prêt.
4. Dans le menu de gauche, ouvrez **SQL Editor**, puis **New query**.
5. Ouvrez le fichier `supabase/schema.sql` de ce dossier, copiez **tout** son contenu, collez-le et cliquez sur **Run**. Le message « Success » doit s'afficher.
6. Ouvrez **Authentication → Sign In / Providers → Email** et **désactivez « Confirm email »**, puis enregistrez. Les nouveaux comptes restent de toute façon bloqués tant que vous ne les validez pas.
7. Ouvrez **Project Settings → API** et notez deux valeurs :
   - **Project URL** (par exemple `https://abcd1234.supabase.co`)
   - la clé **anon public**, une longue suite de caractères

## Étape 2 – Mettre le code sur GitHub

1. Créez un compte sur **github.com**.
2. Cliquez sur **+ → New repository** :
   - Repository name : `manasystems`
   - **Public**. C'est nécessaire pour le site web gratuit. Le code ne contient aucun mot de passe : la sécurité repose sur les règles de la base.
   - Cliquez sur **Create repository**.
3. Sur la page du dépôt, cliquez sur **uploading an existing file**. Glissez-y **tout le contenu** de ce dossier, y compris le dossier caché **.github** :
   - Sur Mac, appuyez sur **Cmd + Maj + .** dans le Finder pour afficher les dossiers cachés.
   - Sur Windows, cochez **Affichage → Éléments masqués**.
4. Cliquez sur **Commit changes**.

## Étape 3 – Renseigner les paramètres secrets

Dans le dépôt, ouvrez **Settings → Secrets and variables → Actions → New repository secret**. Créez ces secrets un par un :

| Nom du secret | Valeur |
| --- | --- |
| `SUPABASE_URL` | la Project URL de l'étape 1 |
| `SUPABASE_ANON_KEY` | la clé anon public de l'étape 1 |
| `ANDROID_KEYSTORE_B64` | le contenu du fichier `secret-cle-android.txt` fourni à part (ne le mettez jamais dans le dépôt) |
| `PC_TEL` | facultatif : le numéro du PC sécurité, affiché aux agents en cas d'alerte sans réseau |

Ouvrez ensuite **Settings → Pages**, et sous « Source » choisissez **GitHub Actions**.

## Étape 4 – Lancer la construction

1. Ouvrez l'onglet **Actions**, cliquez sur **Construire ManaSystems**, puis sur **Run workflow**.
2. Attendez environ 8 minutes que la coche devienne verte.
3. Vous obtenez alors :
   - **le site web**, à l'adresse `https://VOTRE-NOM-GITHUB.github.io/manasystems/`
   - **l'APK**, dans la page **Releases** du dépôt (fichier `ManaSystems.apk`), avec un lien direct qui reste toujours le même : `https://github.com/VOTRE-NOM-GITHUB/manasystems/releases/latest/download/ManaSystems.apk`

Chaque modification du dépôt relance la construction automatiquement.

## Étape 5 – Premiers pas

1. Ouvrez le site web et cliquez sur **Créer un compte**. **Le premier compte créé devient administrateur** : créez donc le vôtre en premier.
2. Dans **Clients, sites et agents**, créez vos clients, vos sites (accès, consignes, points de ronde) et vos fiches agents.
   - Sur place, le bouton **Enregistrer ma position** donne au site sa position GPS. Elle sert à vérifier que les prises de service se font bien sur le site.
3. Dans **Planning**, créez les missions.
4. Envoyez à chaque agent le lien de l'APK. Il l'installe, puis crée son compte depuis l'application.
5. Dans **Utilisateurs**, donnez à chaque compte son rôle (Agent, Exploitant ou Administrateur). Pour un agent, reliez aussi le compte à sa fiche agent.

## Installer l'APK sur un téléphone Android

1. Ouvrez le lien de l'APK sur le téléphone, puis touchez **Télécharger**.
2. Ouvrez le fichier. Android demande d'autoriser l'installation depuis cette source : acceptez.
3. Au premier lancement, autorisez la **localisation** (« Lorsque l'appli est en cours d'utilisation ») et les **notifications**.
4. Les mises à jour s'installent de la même façon, par-dessus l'ancienne version, sans perdre de données.

## Ce que fait l'application

- **Agents (APK)** :
  - voir leurs missions ;
  - prendre et finir leur service, avec la position GPS enregistrée ;
  - pointer les points de ronde ;
  - tenir la main courante, avec photos ;
  - rédiger les rapports d'intervention ;
  - déclencher une alerte travailleur isolé, qui arrive au PC avec leur position ;
  - recevoir un rappel 30 minutes avant chaque mission ;
  - continuer à travailler **sans réseau** : les saisies partent dès le retour du réseau.
- **Exploitation (web)** :
  - tableau de bord et liste « À traiter » ;
  - alertes travailleur isolé en direct, avec un signal sonore ;
  - agents en service et leur dernière position ;
  - planning avec détection des conflits ;
  - validation des rapports ;
  - clients, sites et agents ;
  - suivi des cartes CNAPS ;
  - exports PDF et CSV.
- **Administrateur** : facturation mensuelle avec majorations de nuit et de dimanche, et gestion des utilisateurs.

## Limites à connaître

- L'alerte travailleur isolé est **logicielle**. Elle n'est pas certifiée et ne remplace pas un dispositif homologué quand un client ou la réglementation en exige un.
- La position est envoyée toutes les 2 minutes **tant que l'application est ouverte** et que l'agent est en service. Le suivi téléphone verrouillé n'est pas prévu dans cette version.
- Les exports PDF et CSV se font depuis la version web, sur ordinateur.
- L'APK est une version installée directement, sans le Play Store. Une publication sur le Play Store demande un compte Google Play Console (25 $, une seule fois).

## Sauvegardes

Supabase sauvegarde la base chaque jour, à partir de l'offre Pro. Avec l'offre gratuite, exportez régulièrement vos données : **Database → Backups**, ou un export CSV de chaque table.
