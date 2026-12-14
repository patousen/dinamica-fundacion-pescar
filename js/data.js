/**
 * Datos fijos del juego Escala Argentina.
 * Todo es determinista (sin Math.random). Los aspectRatio coinciden con el viewBox de cada SVG.
 */
(function () {
  "use strict";

  const ITEMS = {
    obelisco: {
      name: "Obelisco de Buenos Aires",
      size: 67.5,
      unit: "m",
      measureAxis: "height",
      aspectRatio: 0.1496,
      src: "./assets/silhouettes/obelisco.svg",
      tooltip: "Altura total desde la base hasta la punta"
    },
    argentinosaurus: {
      name: "Argentinosaurus",
      size: 15.0,
      unit: "m",
      measureAxis: "height",
      aspectRatio: 2.5352,
      src: "./assets/silhouettes/argentinosaurus.svg",
      tooltip: "Altura erguida desde el suelo hasta la cabeza"
    },
    amargasaurus: {
      name: "Amargasaurus",
      size: 10.0,
      unit: "m",
      measureAxis: "width",
      aspectRatio: 3.2314,
      src: "./assets/silhouettes/amargasaurus.svg",
      tooltip: "Largo total desde el hocico hasta la punta de la cola"
    },
    ballenaFranca: {
      name: "Ballena Franca Austral",
      size: 15.0,
      unit: "m",
      measureAxis: "width",
      aspectRatio: 3.3537,
      src: "./assets/silhouettes/ballena-franca.svg",
      tooltip: "Largo total adulto de hocico a aleta caudal"
    },
    carnotaurus: {
      name: "Carnotaurus",
      size: 3.5,
      unit: "m",
      measureAxis: "height",
      aspectRatio: 2.2293,
      src: "./assets/silhouettes/carnotaurus.svg",
      tooltip: "Altura erguida desde el suelo hasta el lomo/cabeza"
    },
    persona: {
      name: "Persona adulta promedio",
      size: 1.75,
      unit: "m",
      measureAxis: "height",
      aspectRatio: 0.3115,
      src: "./assets/silhouettes/persona.svg",
      tooltip: "Altura erguida desde el suelo hasta la cabeza"
    },
    condor: {
      name: "Cóndor Andino",
      size: 3.2,
      unit: "m",
      measureAxis: "width",
      aspectRatio: 3.8400,
      src: "./assets/silhouettes/condor.svg",
      tooltip: "Envergadura de punta a punta de las alas extendidas"
    },
    giganotosaurus: {
      name: "Giganotosaurus",
      size: 4.5,
      unit: "m",
      measureAxis: "height",
      aspectRatio: 3.2960,
      src: "./assets/silhouettes/giganotosaurus.svg",
      tooltip: "Altura erguida desde el suelo"
    },
    estatuaLibertad: {
      name: "Estatua de la Libertad",
      size: 93.0,
      unit: "m",
      measureAxis: "height",
      aspectRatio: 0.2645,
      src: "./assets/silhouettes/estatua-libertad.svg",
      tooltip: "Altura total desde la base del pedestal hasta la antorcha"
    },
    carpincho: {
      name: "Carpincho adulto",
      size: 0.62,
      unit: "m",
      measureAxis: "height",
      aspectRatio: 1.7188,
      src: "./assets/silhouettes/carpincho.svg",
      tooltip: "Altura desde el suelo hasta el lomo"
    },
    torreEiffel: {
      name: "Torre Eiffel",
      size: 330.0,
      unit: "m",
      measureAxis: "height",
      aspectRatio: 0.5596,
      src: "./assets/silhouettes/torre-eiffel.svg",
      tooltip: "Altura total hasta la punta de la antena"
    },
    torreEspacial: {
      name: "Torre Espacial (Buenos Aires)",
      size: 200.0,
      unit: "m",
      measureAxis: "height",
      aspectRatio: 0.1650,
      src: "./assets/silhouettes/torre-espacial.svg",
      tooltip: "Altura total de la torre mirador en Villa Soldati"
    },
    buenosAires: {
      name: "Provincia de Buenos Aires",
      size: 840,
      unit: "km",
      measureAxis: "height",
      aspectRatio: 0.7053,
      src: "./assets/silhouettes/buenos-aires.svg",
      tooltip: "Extensión máxima norte-sur"
    },
    tucuman: {
      name: "Provincia de Tucumán",
      size: 190,
      unit: "km",
      measureAxis: "height",
      aspectRatio: 0.8047,
      src: "./assets/silhouettes/tucuman.svg",
      tooltip: "Extensión máxima norte-sur"
    },
    santaCruz: {
      name: "Provincia de Santa Cruz",
      size: 730,
      unit: "km",
      measureAxis: "height",
      aspectRatio: 0.7919,
      src: "./assets/silhouettes/santa-cruz.svg",
      tooltip: "Extensión máxima norte-sur"
    },
    chaco: {
      name: "Provincia del Chaco",
      size: 445,
      unit: "km",
      measureAxis: "height",
      aspectRatio: 1.1469,
      src: "./assets/silhouettes/chaco.svg",
      tooltip: "Extensión máxima norte-sur de la provincia"
    }
  };

  const MATCHES = [
    {
      id: 1,
      name: "Actividad Principal",
      label: "Actividad Principal",
      challenges: [
        {
          ref: ITEMS.obelisco,
          target: ITEMS.argentinosaurus,
          fact: "El Argentinosaurus, hallado en la Patagonia, es uno de los dinosaurios más grandes conocidos: medía unos 35 m de largo y su cabeza llegaba a unos 15 m de altura."
        },
        {
          ref: ITEMS.amargasaurus,
          target: ITEMS.ballenaFranca,
          fact: "El Amargasaurus cazaui, hallado en Neuquén, medía unos 10 m de largo y llevaba dos hileras de largas espinas sobre su cuello."
        },
        {
          ref: ITEMS.argentinosaurus,
          target: ITEMS.carnotaurus,
          fact: "El Carnotaurus, un carnívoro patagónico, medía unos 3,5 m de alto; mucho más bajo que el gigantesco Argentinosaurus herbívoro."
        },
        {
          ref: ITEMS.buenosAires,
          target: ITEMS.tucuman,
          fact: "La provincia de Buenos Aires se extiende unos 840 km de norte a sur, mientras que Tucumán, la provincia más pequeña de Argentina, mide apenas unos 190 km."
        },
        {
          ref: ITEMS.persona,
          target: ITEMS.condor,
          fact: "El cóndor andino, ave emblemática de la Argentina, puede alcanzar 3,2 m de envergadura al extender sus alas."
        }
      ]
    },
    {
      id: 2,
      name: "Bonus Opcional",
      label: "Bonus Opcional",
      challenges: [
        {
          ref: ITEMS.giganotosaurus,
          target: ITEMS.persona,
          fact: "El Giganotosaurus carolinii, descubierto en Neuquén, podía erguirse a unos 4,5 m de altura, más del doble que una persona adulta."
        },
        {
          ref: ITEMS.estatuaLibertad,
          target: ITEMS.obelisco,
          fact: "La Estatua de la Libertad mide 93 m desde la base del pedestal hasta la antorcha; el Obelisco porteño mide 67,5 m."
        },
        {
          ref: ITEMS.santaCruz,
          target: ITEMS.chaco,
          fact: "La Provincia del Chaco tiene unos 445 km de extensión norte-sur, mientras que Santa Cruz alcanza unos 780 km de largo."
        },
        {
          ref: ITEMS.persona,
          target: ITEMS.carpincho,
          fact: "El carpincho (Hydrochoerus hydrochaeris), el roedor más grande del mundo y fauna típica argentina, mide unos 0,62 m de alto al lomo."
        },
        {
          ref: ITEMS.torreEiffel,
          target: ITEMS.torreEspacial,
          fact: "La Torre Eiffel mide 330 m hasta la punta de la antena, mientras que la Torre Espacial de Villa Soldati (Buenos Aires) llega a 200 m."
        }
      ]
    }
  ];

  window.GAME_DATA = { ITEMS: ITEMS, MATCHES: MATCHES };
})();
