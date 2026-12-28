Scénario de démonstration

Avant la séance

Lancez npm run dev et ouvrez http://localhost:5173.
Créez votre compte, mettez son e-mail dans ADMIN_EMAIL, puis redémarrez l'API.
Prévoyez une fenêtre normale pour vous (enseignant) et une fenêtre privée pour l'étudiante.

1. Présentation
« Mes tâches permet d'organiser son travail personnel et de collaborer en équipe. » Montrez le schéma : React → Express → MySQL.

2. Comptes
Dans la fenêtre privée, l'étudiante crée son compte. Expliquez que chacun ne voit que ses tâches personnelles et celles qui lui sont assignées.

3. Catégories (enseignant)
Dans « Gestion des catégories », créez « Cours ».

4. Tâche personnelle
Ajoutez « Préparer le TP » avec le projet « TP React », la priorité haute, une échéance à demain et la catégorie « Cours ».

5. Suivi

Passez la tâche à « En cours ».
Montrez le tableau de bord, puis la recherche (touche /) et les filtres.

6. Équipe
Créez l'équipe « Classe Web » et donnez le code d'invitation à l'étudiante. Elle rejoint l'équipe depuis « Gestion des équipes ».

7. Projet d'équipe
Sur la carte de l'équipe, ajoutez le projet « Site vitrine ». L'étudiante recharge la page pour le voir.

8. Assignation
Créez une tâche «    ». Dans « Administration », modifiez-la et choisissez Équipe → Projet lié → Assignée à (l'étudiante).

9. Collaboration en direct
La tâche doit apparaître chez l'étudiante sans recharger. Elle la passe à « Terminée » et vous voyez le changement de votre côté.