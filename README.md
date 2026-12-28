<<<<<<< HEAD
# Mes tâches

Application web de gestion de tâches personnelles et collaboratives, construite avec React, Express et MySQL. Ce guide explique comment l’installer, la lancer et utiliser ses principales fonctions.

## 1. Prérequis

- Node.js 18 ou une version plus récente, avec npm.
- MySQL démarré (par exemple depuis Laragon).
- Un navigateur récent.

## 2. Installer et configurer l’application

Ouvrez un terminal dans le dossier du projet, puis installez les dépendances :

```powershell
npm install
```

Par défaut, l’application se connecte à MySQL sur `127.0.0.1:3306` avec l’utilisateur `root`, sans mot de passe, et utilise la base `mes_taches`. Au premier démarrage, elle crée la base et les tables nécessaires.

Si votre configuration MySQL est différente, définissez les variables dans PowerShell avant de démarrer l’application :

```powershell
$env:DB_HOST = "127.0.0.1"
$env:DB_PORT = "3306"
$env:DB_USER = "root"
$env:DB_PASSWORD = "votre-mot-de-passe"
$env:DB_NAME = "mes_taches"
$env:SESSION_SECRET = "remplacez-par-une-cle-longue-et-aleatoire"
```

Gardez ce terminal ouvert : les variables définies ainsi sont disponibles pour les commandes lancées dans ce terminal.

## 3. Lancer l’application

Vérifiez que MySQL est démarré, puis lancez le mode développement :

```powershell
npm run dev
```

Ouvrez ensuite <http://localhost:5173>. Le serveur API tourne sur le port `3002`. Laissez le terminal ouvert pendant l’utilisation. Pour arrêter les serveurs, appuyez sur `Ctrl+C` dans ce terminal.

## 4. Créer un compte ou se connecter

1. Sur l’écran d’accueil, sélectionnez **Créer un compte**.
2. Saisissez votre nom, votre adresse e-mail et un mot de passe d’au moins 8 caractères.
3. Après la création du compte, l’application ouvre votre espace de travail.
4. Lors de vos prochaines visites, connectez-vous avec la même adresse e-mail et le même mot de passe.

Chaque compte dispose de ses tâches personnelles. Les tâches d’équipe sont visibles selon l’appartenance à l’équipe et les assignations.

## 5. Créer et organiser des tâches

1. Ouvrez **Tâches** dans le menu ou cliquez sur **+ Nouvelle tâche** depuis le tableau de bord.
2. Saisissez le titre, puis choisissez au besoin un projet, une priorité, une échéance, une catégorie, un statut, une description et des notes.
3. Enregistrez la tâche. Les statuts disponibles sont **À faire**, **En cours** et **Terminée**.
4. Pour modifier une tâche, cliquez sur son titre ou sur l’icône de modification. Utilisez la case à cocher pour la terminer ou la rouvrir rapidement.
5. Pour supprimer une tâche, utilisez l’icône de suppression. L’application propose une action **Annuler** après la suppression.

Dans la page **Tâches**, utilisez les filtres pour afficher les tâches du jour, de la semaine, en retard ou toutes les tâches. Vous pouvez aussi filtrer par statut et projet, rechercher du texte et modifier le tri.

Le tableau de bord présente les compteurs de tâches, les échéances proches et les tâches prioritaires. Cliquez sur un compteur pour ouvrir la liste correspondante.

## 6. Créer et utiliser des catégories

1. Ouvrez **Gestion des catégories**.
2. Entrez un nom, par exemple « Travail » ou « Maison », puis cliquez sur **Créer la catégorie**.
3. Ouvrez ou modifiez une tâche et choisissez cette catégorie dans le champ correspondant.

Les catégories sont propres à votre compte. La page affiche le nombre de tâches associées à chacune.

## 7. Collaborer avec une équipe

### Créer une équipe

1. Ouvrez **Gestion des équipes**.
2. Saisissez un nom et cliquez sur **Créer une équipe**.
3. Copiez le code d’invitation affiché sur la carte de l’équipe et partagez-le avec les personnes à inviter.
4. Dans cette même page, ajoutez des projets à l’équipe.

### Rejoindre une équipe

1. Ouvrez **Gestion des équipes**.
2. Saisissez le code d’invitation reçu, puis cliquez sur **Rejoindre**.
3. Consultez les projets dans **Projets**. Les tâches assignées apparaissent dans votre liste de tâches.

Les changements de tâches sont transmis aux membres concernés pendant que l’application est ouverte.

## 8. Importer, exporter et choisir le thème

- Utilisez l’icône de téléchargement dans l’en-tête pour exporter vos tâches au format JSON.
- Utilisez l’icône d’importation pour sélectionner un fichier JSON exporté depuis Mes tâches.
- Utilisez le bouton de thème pour passer entre le mode automatique, clair et sombre.

Conservez les fichiers exportés dans un endroit sûr : ils peuvent servir de copie de vos tâches.

## 9. Activer l’administration

Pour donner le rôle administrateur à un compte :

1. Créez d’abord le compte normalement depuis l’application.
2. Arrêtez `npm run dev` avec `Ctrl+C`.
3. Dans le même terminal PowerShell, définissez l’adresse du compte et relancez l’application :

   ```powershell
   $env:ADMIN_EMAIL = "admin@example.com"
   npm run dev
   ```

4. Déconnectez-vous puis reconnectez-vous avec ce compte. La rubrique **Administration** permet de consulter les statistiques, gérer les comptes et modifier ou supprimer les tâches de la plateforme.

Le rôle est attribué au démarrage du serveur. Gardez `ADMIN_EMAIL` défini dans le terminal utilisé pour lancer le serveur.

## 10. Démarrer en mode production

Construisez les fichiers de l’interface :

```powershell
npm run build
```

Puis lancez le serveur :

```powershell
npm start
```

Sans configuration supplémentaire, ouvrez <http://localhost:3002>. Pour utiliser un autre port, définissez `PORT` avant le démarrage, par exemple :

```powershell
$env:PORT = "3001"
npm start
```

## Dépannage

- **Erreur de connexion MySQL** : vérifiez que MySQL est démarré, puis contrôlez `DB_HOST`, `DB_PORT`, `DB_USER` et `DB_PASSWORD` dans le terminal du serveur.
- **L’interface ne répond pas** : vérifiez que `npm run dev` est toujours actif et ouvrez <http://localhost:5173>.
- **Une modification du serveur ne semble pas prise en compte** : arrêtez puis relancez `npm run dev`. Rechargez l’interface avec `Ctrl+F5`.
- **Accès administrateur absent** : vérifiez `ADMIN_EMAIL`, redémarrez le serveur, puis déconnectez-vous et reconnectez-vous.
=======
# tasks
>>>>>>> 637858e110086b4571f0c2b54a09ea740fb0bbbb
