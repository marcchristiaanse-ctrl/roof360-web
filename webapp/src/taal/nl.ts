// Nederlands: de basistaal. Elke tekst die vertaald kan worden staat hier met een vaste code.
// Een nieuwe tekst? Zet hem hier, en (als je wilt) in en.ts / de.ts / fr.ts.
// {naam} = een waarde die later wordt ingevuld, bv. {n} voor een aantal.
// Codes die met 'roof.' of 'measurement.' beginnen komen 1-op-1 uit de iOS-app (RoofLocalization.swift).
export const nl = {
  // ── Overal ──
  'common.start': 'Start',
  'common.back': 'Terug',
  'common.cancel': 'Annuleren',
  'common.save': 'Opslaan',
  'common.delete': 'Verwijderen',
  'common.comingSoon': 'Dit scherm wordt nog gebouwd.',
  'roof.common.done': 'Gereed',

  // ── Thuisscherm ──
  'home.subtitle': 'Inmeten en inspecteren van platte daken',
  'home.slogan': 'SNEL · NAUWKEURIG · PROFESSIONEEL',
  'home.resume.caption': 'HERVAT LAATSTE WERK',
  'home.resume.exampleLine': 'Voorbeeld · Dakvlak',
  'home.agenda.title': 'Agenda',
  'home.agenda.empty': 'Geen opnames vandaag',
  'home.tile.newProject.title': 'Nieuw project',
  'home.tile.newProject.subtitle': 'Start een nieuwe meting',
  'home.tile.projects.title': 'Projecten',
  'home.tile.projects.subtitle': 'Bekijk en beheer',
  'home.tile.clients.title': 'Opdrachtgevers',
  'home.tile.clients.subtitle': 'Beheer je relaties',
  'home.tile.buildings.title': 'Gebouwen',
  'home.tile.buildings.subtitle': 'Bekijk en beheer gebouwen',
  'home.tile.quickPhotos.title': "Snelle foto's",
  'home.tile.quickPhotos.subtitle': 'Maak en voeg direct toe',
  'home.tile.account.title': 'Account',
  'home.tile.account.subtitle': 'Inloggen, lidmaatschappen en taal',
  'home.tile.service.title': 'Calamiteiten',
  'home.tile.service.subtitle': 'Lekkages en werkbonnen',

  // ── Account ──
  'account.title': 'Account',
  'account.loggedInAs': 'Ingelogd als',
  'account.memberships': 'Lidmaatschappen',
  'account.memberships.none': 'Geen lidmaatschappen gevonden.',
  'account.membership.active': 'Actief',
  'account.membership.inactive': 'Niet actief',
  'account.logout': 'Uitloggen',
  'account.login': 'Inloggen',
  'account.email': 'E-mailadres',
  'account.password': 'Wachtwoord',
  'account.language': 'Taal',
  'account.language.app': 'Taal van de app',
  'account.language.report': 'Taal van rapporten (PDF)',
  'account.language.note': 'Nog niet alle schermen zijn vertaald. Wat nog niet vertaald is, staat in het Nederlands.',

  // ── Foutmeldingen bij inloggen en server ──
  'error.login.invalid': 'E-mailadres of wachtwoord klopt niet.',
  'error.login.notConfirmed': 'Je e-mailadres is nog niet bevestigd. Kijk in je mail.',
  'error.network': 'Geen verbinding met de server. Controleer je internet.',
  'error.rateLimit': 'Te veel pogingen. Wacht even en probeer het opnieuw.',
  'error.generic': 'Er ging iets mis: {tekst}',

  // ── Projecten ──
  'projects.title': 'Projecten',
  'projects.new': 'Nieuw project',
  'projects.search': 'Zoek op naam, adres of ordernummer',
  'projects.count': 'Projecten · {n}',
  'projects.empty': 'Nog geen projecten op de server. Maak er een met de knop hieronder.',
  'projects.notFound': 'Geen project gevonden met deze zoekterm.',
  'projects.iphoneNote': 'Projecten die je op je iPhone hebt gemaakt staan hier nog niet. Die blijven voorlopig op je iPhone.',
  'company.noActiveMembership': 'Je bent nog geen actief lid van een bedrijf.',

  // ── Uit de iOS-app (alvast klaar voor de schermen die nog volgen) ──
  'roof.media.title': 'Media',
  'roof.media.action.takePhoto': 'Foto maken',
  'roof.media.photos.count': "Foto's ({n})",
  'roof.media.photos.empty': "Nog geen foto's toegevoegd",
  'roof.media.includeInReport': 'Opnemen in rapport',
  'roof.media.error.importFailed': 'Media kon niet worden geïmporteerd: {tekst}',
  'roof.surface.title': 'Dakoppervlak',
  'roof.surface.measurement.grossArea': 'Bruto gemeten oppervlakte',
  'roof.survey.overview.title': 'Opname-overzicht',
  'measurement.session.paused': 'Meting gepauzeerd',
};

export type Sleutel = keyof typeof nl;
