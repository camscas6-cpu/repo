// ============================================================
// ESPAÑA EN GUERRA — Datos de municipios (muestra funcional)
// ============================================================
// NOTA: Este es un listado de MUESTRA con municipios reales
// seleccionados de distintas comunidades autónomas y provincias.
// Los datos de POB (población) y SUP (superficie) son valores
// provisionales basados en referencias públicas aproximadas.
// Posteriormente se pueden importar miles de municipios mediante JSON/CSV.

const MUNICIPIOS_MUESTRA = [
  // Cataluña
  {
    id: "08001",
    name: "Barcelona",
    province: "Barcelona",
    autonomousCommunity: "Cataluña",
    population: 1664182,
    surface: 101.9,
    provisional: true
  },
  {
    id: "08127",
    name: "Esparreguera",
    province: "Barcelona",
    autonomousCommunity: "Cataluña",
    population: 13500,
    surface: 13.5,
    provisional: true
  },
  {
    id: "08209",
    name: "Terrassa",
    province: "Barcelona",
    autonomousCommunity: "Cataluña",
    population: 225000,
    surface: 70.2,
    provisional: true
  },
  {
    id: "08189",
    name: "Sabadell",
    province: "Barcelona",
    autonomousCommunity: "Cataluña",
    population: 210000,
    surface: 37.8,
    provisional: true
  },
  {
    id: "43020",
    name: "Tarragona",
    province: "Tarragona",
    autonomousCommunity: "Cataluña",
    population: 135000,
    surface: 62.0,
    provisional: true
  },
  {
    id: "25120",
    name: "Lleida",
    province: "Lleida",
    autonomousCommunity: "Cataluña",
    population: 140000,
    surface: 211.9,
    provisional: true
  },
  {
    id: "17091",
    name: "Girona",
    province: "Girona",
    autonomousCommunity: "Cataluña",
    population: 100000,
    surface: 14.2,
    provisional: true
  },

  // Comunidad de Madrid
  {
    id: "28079",
    name: "Madrid",
    province: "Madrid",
    autonomousCommunity: "Comunidad de Madrid",
    population: 3300000,
    surface: 604.3,
    provisional: true
  },
  {
    id: "28091",
    name: "Alcalá de Henares",
    province: "Madrid",
    autonomousCommunity: "Comunidad de Madrid",
    population: 200000,
    surface: 88.2,
    provisional: true
  },

  // Comunidad Valenciana
  {
    id: "46250",
    name: "Valencia",
    province: "Valencia",
    autonomousCommunity: "Comunitat Valenciana",
    population: 810000,
    surface: 134.6,
    provisional: true
  },
  {
    id: "03019",
    name: "Alicante",
    province: "Alicante",
    autonomousCommunity: "Comunitat Valenciana",
    population: 340000,
    surface: 201.4,
    provisional: true
  },

  // Andalucía
  {
    id: "41091",
    name: "Sevilla",
    province: "Sevilla",
    autonomousCommunity: "Andalucía",
    population: 690000,
    surface: 140.8,
    provisional: true
  },
  {
    id: "18087",
    name: "Granada",
    province: "Granada",
    autonomousCommunity: "Andalucía",
    population: 235000,
    surface: 88.0,
    provisional: true
  },
  {
    id: "29087",
    name: "Málaga",
    province: "Málaga",
    autonomousCommunity: "Andalucía",
    population: 580000,
    surface: 398.5,
    provisional: true
  },

  // País Vasco
  {
    id: "48008",
    name: "Bilbao",
    province: "Bizkaia",
    autonomousCommunity: "País Vasco",
    population: 345000,
    surface: 41.3,
    provisional: true
  },
  {
    id: "20068",
    name: "San Sebastián",
    province: "Gipuzkoa",
    autonomousCommunity: "País Vasco",
    population: 185000,
    surface: 60.9,
    provisional: true
  },

  // Galicia
  {
    id: "15030",
    name: "A Coruña",
    province: "A Coruña",
    autonomousCommunity: "Galicia",
    population: 245000,
    surface: 37.8,
    provisional: true
  },
  {
    id: "32064",
    name: "Ourense",
    province: "Ourense",
    autonomousCommunity: "Galicia",
    population: 105000,
    surface: 84.5,
    provisional: true
  },

  // Castilla y León
  {
    id: "47186",
    name: "Valladolid",
    province: "Valladolid",
    autonomousCommunity: "Castilla y León",
    population: 300000,
    surface: 205.6,
    provisional: true
  },
  {
    id: "40020",
    name: "Segovia",
    province: "Segovia",
    autonomousCommunity: "Castilla y León",
    population: 52000,
    surface: 140.6,
    provisional: true
  },
  {
    id: "42119",
    name: "Soria",
    province: "Soria",
    autonomousCommunity: "Castilla y León",
    population: 40000,
    surface: 271.8,
    provisional: true
  },

  // Aragón
  {
    id: "50297",
    name: "Zaragoza",
    province: "Zaragoza",
    autonomousCommunity: "Aragón",
    population: 675000,
    surface: 973.8,
    provisional: true
  },

  // Murcia
  {
    id: "30016",
    name: "Murcia",
    province: "Murcia",
    autonomousCommunity: "Región de Murcia",
    population: 450000,
    surface: 881.9,
    provisional: true
  },

  // Canarias
  {
    id: "35018",
    name: "Las Palmas de Gran Canaria",
    province: "Las Palmas",
    autonomousCommunity: "Canarias",
    population: 380000,
    surface: 100.6,
    provisional: true
  },
  {
    id: "38038",
    name: "Santa Cruz de Tenerife",
    province: "Santa Cruz de Tenerife",
    autonomousCommunity: "Canarias",
    population: 210000,
    surface: 150.6,
    provisional: true
  },

  // Baleares
  {
    id: "07040",
    name: "Palma",
    province: "Illes Balears",
    autonomousCommunity: "Illes Balears",
    population: 415000,
    surface: 208.6,
    provisional: true
  },

  // Asturias
  {
    id: "33044",
    name: "Oviedo",
    province: "Asturias",
    autonomousCommunity: "Principado de Asturias",
    population: 220000,
    surface: 186.7,
    provisional: true
  },

  // Extremadura
  {
    id: "06072",
    name: "Badajoz",
    province: "Badajoz",
    autonomousCommunity: "Extremadura",
    population: 150000,
    surface: 1471.8,
    provisional: true
  },

  // Castilla-La Mancha
  {
    id: "45141",
    name: "Toledo",
    province: "Toledo",
    autonomousCommunity: "Castilla-La Mancha",
    population: 85000,
    surface: 232.1,
    provisional: true
  },

  // Navarra
  {
    id: "31201",
    name: "Pamplona",
    province: "Navarra",
    autonomousCommunity: "Comunidad Foral de Navarra",
    population: 205000,
    surface: 23.6,
    provisional: true
  },

  // La Rioja
  {
    id: "26091",
    name: "Logroño",
    province: "La Rioja",
    autonomousCommunity: "La Rioja",
    population: 155000,
    surface: 79.7,
    provisional: true
  },

  // Cantabria
  {
    id: "39075",
    name: "Santander",
    province: "Cantabria",
    autonomousCommunity: "Cantabria",
    population: 170000,
    surface: 34.8,
    provisional: true
  },
  {
    id: "39024",
    name: "Torrelavega",
    province: "Cantabria",
    autonomousCommunity: "Cantabria",
    population: 50000,
    surface: 16.0,
    provisional: true
  },

  // Ceuta y Melilla
  {
    id: "51001",
    name: "Ceuta",
    province: "Ceuta",
    autonomousCommunity: "Ceuta",
    population: 84000,
    surface: 18.5,
    provisional: true
  },
  {
    id: "52001",
    name: "Melilla",
    province: "Melilla",
    autonomousCommunity: "Melilla",
    population: 85000,
    surface: 12.3,
    provisional: true
  },
];

window.MUNICIPIOS_MUESTRA = MUNICIPIOS_MUESTRA;
