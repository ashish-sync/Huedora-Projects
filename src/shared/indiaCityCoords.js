/**
 * [latitude, longitude] of the main cities by map region (keys as in indiaStatesMap.js).
 * City centres to about 1 km: for placing a dot on the country map, nothing finer.
 */
export const INDIA_CITY_COORDS = {
  'andaman-nicobar': { 'port blair': [11.623, 92.726] },
  'andhra-pradesh': {
    visakhapatnam: [17.687, 83.219], vizag: [17.687, 83.219], vijayawada: [16.506, 80.648], guntur: [16.307, 80.437],
    nellore: [14.443, 79.987], kurnool: [15.828, 78.037], tirupati: [13.629, 79.419], rajahmundry: [17.0, 81.804],
    kakinada: [16.989, 82.247], anantapur: [14.682, 77.601], kadapa: [14.467, 78.824], ongole: [15.506, 80.05],
    eluru: [16.711, 81.095], srikakulam: [18.297, 83.897], vizianagaram: [18.107, 83.396], chittoor: [13.217, 79.1],
  },
  'arunachal-pradesh': { itanagar: [27.084, 93.605], tawang: [27.586, 91.859], pasighat: [28.066, 95.327] },
  assam: {
    guwahati: [26.144, 91.736], dibrugarh: [27.473, 94.912], silchar: [24.833, 92.779], jorhat: [26.751, 94.204],
    tezpur: [26.651, 92.784], nagaon: [26.348, 92.684], tinsukia: [27.489, 95.36], bongaigaon: [26.476, 90.558],
  },
  bihar: {
    patna: [25.595, 85.137], gaya: [24.796, 85.004], bhagalpur: [25.244, 86.972], muzaffarpur: [26.121, 85.365],
    darbhanga: [26.152, 85.897], purnia: [25.777, 87.475], begusarai: [25.418, 86.129], ara: [25.556, 84.663],
    katihar: [25.54, 87.58], motihari: [26.648, 84.917], siwan: [26.22, 84.357], sasaram: [24.949, 84.031],
  },
  chandigarh: { chandigarh: [30.733, 76.779] },
  chhattisgarh: {
    raipur: [21.251, 81.63], bhilai: [21.194, 81.351], bilaspur: [22.08, 82.139], durg: [21.19, 81.285],
    korba: [22.36, 82.75], raigarh: [21.897, 83.395], jagdalpur: [19.074, 82.008], ambikapur: [23.118, 83.195],
  },
  'dnh-dd': { silvassa: [20.274, 72.997], daman: [20.397, 72.833], diu: [20.714, 70.987] },
  delhi: { delhi: [28.614, 77.209], 'new delhi': [28.614, 77.209] },
  goa: { panaji: [15.491, 73.828], margao: [15.283, 73.986], mapusa: [15.592, 73.809], 'vasco da gama': [15.398, 73.811], ponda: [15.403, 74.015] },
  gujarat: {
    ahmedabad: [23.023, 72.571], surat: [21.17, 72.831], vadodara: [22.307, 73.181], baroda: [22.307, 73.181],
    rajkot: [22.304, 70.802], bhavnagar: [21.764, 72.152], jamnagar: [22.471, 70.058], gandhinagar: [23.216, 72.637],
    junagadh: [21.522, 70.458], anand: [22.565, 72.929], bharuch: [21.705, 72.996], navsari: [20.947, 72.952],
    vapi: [20.372, 72.905], valsad: [20.599, 72.934], mehsana: [23.588, 72.369], bhuj: [23.242, 69.667],
    gandhidham: [23.075, 70.134], morbi: [22.812, 70.838], nadiad: [22.694, 72.861], palanpur: [24.172, 72.434],
    godhra: [22.778, 73.614], porbandar: [21.642, 69.61], surendranagar: [22.728, 71.638], amreli: [21.603, 71.222],
  },
  haryana: {
    gurugram: [28.459, 77.027], gurgaon: [28.459, 77.027], faridabad: [28.409, 77.318], panipat: [29.391, 76.963],
    ambala: [30.378, 76.777], karnal: [29.686, 76.991], hisar: [29.149, 75.722], rohtak: [28.895, 76.607],
    sonipat: [28.993, 77.015], panchkula: [30.694, 76.861], yamunanagar: [30.129, 77.288], sirsa: [29.533, 75.018],
    rewari: [28.199, 76.619], bhiwani: [28.793, 76.14], jind: [29.316, 76.316], kurukshetra: [29.97, 76.878],
  },
  'himachal-pradesh': {
    shimla: [31.105, 77.173], dharamshala: [32.219, 76.323], mandi: [31.708, 76.932], solan: [30.905, 77.097],
    kullu: [31.958, 77.109], manali: [32.243, 77.189], una: [31.468, 76.271], baddi: [30.958, 76.791], hamirpur: [31.684, 76.522],
  },
  'jammu-kashmir-ladakh': {
    srinagar: [34.084, 74.797], jammu: [32.726, 74.857], anantnag: [33.731, 75.149], baramulla: [34.198, 74.364],
    udhampur: [32.916, 75.142], kathua: [32.385, 75.517], leh: [34.153, 77.577], kargil: [34.557, 76.126],
  },
  jharkhand: {
    ranchi: [23.344, 85.309], jamshedpur: [22.805, 86.203], dhanbad: [23.796, 86.43], bokaro: [23.669, 86.151],
    deoghar: [24.485, 86.695], hazaribagh: [23.993, 85.361], giridih: [24.185, 86.307], ramgarh: [23.63, 85.52], dumka: [24.267, 87.248],
  },
  karnataka: {
    bengaluru: [12.972, 77.594], bangalore: [12.972, 77.594], mysuru: [12.296, 76.639], mysore: [12.296, 76.639],
    mangaluru: [12.914, 74.856], mangalore: [12.914, 74.856], hubballi: [15.365, 75.124], hubli: [15.365, 75.124],
    dharwad: [15.459, 75.008], belagavi: [15.85, 74.498], belgaum: [15.85, 74.498], kalaburagi: [17.33, 76.834],
    davanagere: [14.464, 75.922], ballari: [15.139, 76.921], vijayapura: [16.83, 75.71], shivamogga: [13.93, 75.568],
    tumakuru: [13.34, 77.101], raichur: [16.212, 77.344], bidar: [17.914, 77.504], hassan: [13.007, 76.096],
    udupi: [13.341, 74.742], hosapete: [15.269, 76.387], chitradurga: [14.226, 76.4], kolar: [13.137, 78.129], mandya: [12.524, 76.896],
  },
  kerala: {
    kochi: [9.932, 76.267], ernakulam: [9.982, 76.3], thiruvananthapuram: [8.524, 76.937], trivandrum: [8.524, 76.937],
    kozhikode: [11.259, 75.78], calicut: [11.259, 75.78], thrissur: [10.528, 76.214], kollam: [8.894, 76.614],
    kannur: [11.874, 75.37], kottayam: [9.592, 76.522], palakkad: [10.787, 76.655], alappuzha: [9.498, 76.339],
    malappuram: [11.051, 76.071], kasaragod: [12.5, 74.99], pathanamthitta: [9.265, 76.787],
  },
  lakshadweep: { kavaratti: [10.567, 72.642] },
  'madhya-pradesh': {
    indore: [22.719, 75.858], bhopal: [23.26, 77.413], jabalpur: [23.182, 79.986], gwalior: [26.218, 78.183],
    ujjain: [23.179, 75.785], sagar: [23.839, 78.738], ratlam: [23.334, 75.038], satna: [24.6, 80.832],
    rewa: [24.531, 81.297], dewas: [22.968, 76.053], chhindwara: [22.057, 78.938], khandwa: [21.834, 76.35],
    burhanpur: [21.313, 76.222], singrauli: [24.199, 82.664], katni: [23.834, 80.394], morena: [26.497, 78.001],
    guna: [24.648, 77.311], vidisha: [23.525, 77.808], shivpuri: [25.424, 77.661], mandsaur: [24.077, 75.069],
  },
  maharashtra: {
    mumbai: [19.076, 72.877], 'navi mumbai': [19.033, 73.029], thane: [19.218, 72.978], pune: [18.52, 73.856],
    'pimpri chinchwad': [18.63, 73.8], nagpur: [21.146, 79.089], nashik: [19.997, 73.79], nasik: [19.997, 73.79],
    aurangabad: [19.876, 75.343], sambhajinagar: [19.876, 75.343], 'chhatrapati sambhajinagar': [19.876, 75.343],
    solapur: [17.66, 75.906], kolhapur: [16.705, 74.243], amravati: [20.937, 77.78], akola: [20.709, 77.0],
    nanded: [19.138, 77.321], sangli: [16.852, 74.581], satara: [17.681, 74.018], latur: [18.409, 76.56],
    ahmednagar: [19.095, 74.75], ahilyanagar: [19.095, 74.75], jalgaon: [21.008, 75.563], dhule: [20.903, 74.777],
    chandrapur: [19.962, 79.296], jalna: [19.841, 75.886], beed: [18.989, 75.76], parbhani: [19.268, 76.771],
    ratnagiri: [16.99, 73.312], wardha: [20.745, 78.602], yavatmal: [20.389, 78.13], gondia: [21.462, 80.196],
    kalyan: [19.24, 73.13], dombivli: [19.218, 73.087], panvel: [18.989, 73.118], bhiwandi: [19.297, 73.063],
    palghar: [19.697, 72.77], vasai: [19.391, 72.839], virar: [19.456, 72.811], malegaon: [20.555, 74.51],
    baramati: [18.152, 74.577], karad: [17.289, 74.182], ichalkaranji: [16.691, 74.461], nandurbar: [21.369, 74.24],
    dharashiv: [18.186, 76.042], osmanabad: [18.186, 76.042], washim: [20.111, 77.133], hingoli: [19.715, 77.149], shirdi: [19.766, 74.477],
  },
  manipur: { imphal: [24.817, 93.937] },
  meghalaya: { shillong: [25.579, 91.893], tura: [25.514, 90.203] },
  mizoram: { aizawl: [23.727, 92.718], lunglei: [22.888, 92.735] },
  nagaland: { kohima: [25.659, 94.11], dimapur: [25.906, 93.727] },
  odisha: {
    bhubaneswar: [20.296, 85.825], cuttack: [20.463, 85.883], rourkela: [22.26, 84.854], sambalpur: [21.467, 83.981],
    berhampur: [19.315, 84.794], puri: [19.813, 85.831], balasore: [21.494, 86.942], jharsuguda: [21.855, 84.006],
    angul: [20.84, 85.102], baripada: [21.934, 86.724], bhadrak: [21.058, 86.496],
  },
  puducherry: { puducherry: [11.941, 79.808], pondicherry: [11.941, 79.808], karaikal: [10.925, 79.838] },
  punjab: {
    ludhiana: [30.901, 75.857], amritsar: [31.634, 74.872], jalandhar: [31.326, 75.576], patiala: [30.34, 76.387],
    bathinda: [30.211, 74.945], mohali: [30.705, 76.718], pathankot: [32.274, 75.652], hoshiarpur: [31.532, 75.911],
    moga: [30.816, 75.172], firozpur: [30.933, 74.622], sangrur: [30.245, 75.842], batala: [31.809, 75.203],
  },
  rajasthan: {
    jaipur: [26.912, 75.787], jodhpur: [26.239, 73.024], udaipur: [24.585, 73.712], kota: [25.214, 75.865],
    ajmer: [26.45, 74.64], bikaner: [28.022, 73.312], alwar: [27.553, 76.635], bhilwara: [25.347, 74.641],
    sikar: [27.609, 75.139], bharatpur: [27.217, 77.49], 'sri ganganagar': [29.904, 73.877], pali: [25.771, 73.323],
    chittorgarh: [24.888, 74.627], jhunjhunu: [28.129, 75.398], hanumangarh: [29.582, 74.329], barmer: [25.753, 71.418],
    tonk: [26.166, 75.79], nagaur: [27.202, 73.734],
  },
  sikkim: { gangtok: [27.331, 88.614] },
  'tamil-nadu': {
    chennai: [13.083, 80.27], coimbatore: [11.016, 76.956], madurai: [9.925, 78.12], tiruchirappalli: [10.79, 78.705],
    trichy: [10.79, 78.705], salem: [11.664, 78.146], tirunelveli: [8.714, 77.757], tiruppur: [11.108, 77.341],
    erode: [11.341, 77.717], vellore: [12.917, 79.132], thoothukudi: [8.764, 78.135], dindigul: [10.367, 77.98],
    thanjavur: [10.787, 79.138], hosur: [12.74, 77.825], nagercoil: [8.183, 77.412], kanchipuram: [12.834, 79.703],
    cuddalore: [11.748, 79.771], karur: [10.96, 78.077], kumbakonam: [10.96, 79.385], namakkal: [11.219, 78.167], villupuram: [11.94, 79.486],
  },
  telangana: {
    hyderabad: [17.385, 78.487], secunderabad: [17.44, 78.498], warangal: [17.969, 79.594], nizamabad: [18.673, 78.094],
    karimnagar: [18.439, 79.129], khammam: [17.247, 80.151], mahbubnagar: [16.749, 77.985], nalgonda: [17.055, 79.267],
    adilabad: [19.664, 78.532], siddipet: [18.102, 78.852], suryapet: [17.141, 79.624], ramagundam: [18.756, 79.475],
  },
  tripura: { agartala: [23.832, 91.287], udaipur: [23.533, 91.485] },
  'uttar-pradesh': {
    lucknow: [26.847, 80.947], kanpur: [26.45, 80.332], ghaziabad: [28.669, 77.454], agra: [27.177, 78.008],
    varanasi: [25.318, 82.974], meerut: [28.984, 77.706], prayagraj: [25.436, 81.846], allahabad: [25.436, 81.846],
    noida: [28.535, 77.391], 'greater noida': [28.474, 77.504], bareilly: [28.367, 79.43], aligarh: [27.897, 78.088],
    moradabad: [28.839, 78.777], saharanpur: [29.968, 77.546], gorakhpur: [26.76, 83.373], jhansi: [25.448, 78.569],
    mathura: [27.492, 77.674], ayodhya: [26.799, 82.204], muzaffarnagar: [29.473, 77.708], firozabad: [27.151, 78.396],
    rampur: [28.79, 79.026], shahjahanpur: [27.883, 79.912], etawah: [26.777, 79.024], sitapur: [27.569, 80.679],
    raebareli: [26.231, 81.233], 'rae bareli': [26.231, 81.233], azamgarh: [26.068, 83.184], jaunpur: [25.746, 82.684], bulandshahr: [28.407, 77.85],
  },
  uttarakhand: {
    dehradun: [30.316, 78.032], haridwar: [29.946, 78.164], roorkee: [29.854, 77.888], haldwani: [29.218, 79.513],
    rishikesh: [30.087, 78.268], rudrapur: [28.975, 79.4], kashipur: [29.21, 78.962], nainital: [29.392, 79.454],
  },
  'west-bengal': {
    kolkata: [22.573, 88.364], howrah: [22.596, 88.264], siliguri: [26.727, 88.395], durgapur: [23.52, 87.312],
    asansol: [23.674, 86.952], bardhaman: [23.232, 87.861], malda: [25.011, 88.141], kharagpur: [22.346, 87.232],
    haldia: [22.067, 88.07], krishnanagar: [23.401, 88.501], jalpaiguri: [26.544, 88.72], baharampur: [24.105, 88.251],
    bankura: [23.231, 87.075], 'cooch behar': [26.324, 89.451], medinipur: [22.425, 87.32], purulia: [23.333, 86.365],
  },
};

export function cityKey(value) {
  return String(value || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
}

/** Every city by name alone, for data that carries no reliable state. */
export const CITY_COORDS_BY_NAME = Object.assign(
  Object.create(null),
  ...Object.values(INDIA_CITY_COORDS).reverse(),
);
