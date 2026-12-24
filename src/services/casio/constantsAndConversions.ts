export interface ScientificConstant {
  code: string;
  symbol: string;
  nameEn: string;
  nameHe: string;
  value: number;
  unit: string;
}

export interface MetricConversion {
  code: string;
  label: string;
  fromUnit: string;
  toUnit: string;
  convert: (x: number) => number;
}

// Official Casio fx-991ES PLUS 40 Scientific Constants (CODATA)
export const SCIENTIFIC_CONSTANTS: ScientificConstant[] = [
  { code: '01', symbol: 'mp', nameEn: 'Proton mass', nameHe: 'מסת פרוטון', value: 1.672621777e-27, unit: 'kg' },
  { code: '02', symbol: 'mn', nameEn: 'Neutron mass', nameHe: 'מסת נויטרון', value: 1.674927351e-27, unit: 'kg' },
  { code: '03', symbol: 'me', nameEn: 'Electron mass', nameHe: 'מסת אלקטרון', value: 9.10938291e-31, unit: 'kg' },
  { code: '04', symbol: 'mμ', nameEn: 'Muon mass', nameHe: 'מסת מיואון', value: 1.883531475e-28, unit: 'kg' },
  { code: '05', symbol: 'a0', nameEn: 'Bohr radius', nameHe: 'רדיוס בוהר', value: 5.2917721092e-11, unit: 'm' },
  { code: '06', symbol: 'h', nameEn: 'Planck constant', nameHe: 'קבוע פלאנק', value: 6.62606957e-34, unit: 'J·s' },
  { code: '07', symbol: 'μN', nameEn: 'Nuclear magneton', nameHe: 'מגנטון גרעיני', value: 5.05078353e-27, unit: 'J/T' },
  { code: '08', symbol: 'μB', nameEn: 'Bohr magneton', nameHe: 'מגנטון בוהר', value: 9.27400968e-24, unit: 'J/T' },
  { code: '09', symbol: 'ħ', nameEn: 'Reduced Planck constant', nameHe: 'קבוע פלאנק המצומצם', value: 1.054571726e-34, unit: 'J·s' },
  { code: '10', symbol: 'α', nameEn: 'Fine-structure constant', nameHe: 'קבוע המבנה הדק', value: 7.2973525698e-3, unit: '' },
  { code: '11', symbol: 're', nameEn: 'Classical electron radius', nameHe: 'רדיוס האלקטרון הקלאסי', value: 2.8179403267e-15, unit: 'm' },
  { code: '12', symbol: 'λc', nameEn: 'Compton wavelength', nameHe: 'אורך גל קומפטון', value: 2.4263102389e-12, unit: 'm' },
  { code: '13', symbol: 'γp', nameEn: 'Proton gyromagnetic ratio', nameHe: 'יחס גירומגנטי של פרוטון', value: 2.675222005e8, unit: 's⁻¹·T⁻¹' },
  { code: '14', symbol: 'λcp', nameEn: 'Proton Compton wavelength', nameHe: 'אורך גל קומפטון של פרוטון', value: 1.32140985623e-15, unit: 'm' },
  { code: '15', symbol: 'λcn', nameEn: 'Neutron Compton wavelength', nameHe: 'אורך גל קומפטון של נויטרון', value: 1.3195909068e-15, unit: 'm' },
  { code: '16', symbol: 'R∞', nameEn: 'Rydberg constant', nameHe: 'קבוע רידברג', value: 10973731.568539, unit: 'm⁻¹' },
  { code: '17', symbol: 'u', nameEn: 'Atomic mass constant', nameHe: 'יחידת מסה אטומית', value: 1.660538921e-27, unit: 'kg' },
  { code: '18', symbol: 'μp', nameEn: 'Proton magnetic moment', nameHe: 'מומנט מגנטי של פרוטון', value: 1.410606743e-26, unit: 'J/T' },
  { code: '19', symbol: 'μe', nameEn: 'Electron magnetic moment', nameHe: 'מומנט מגנטי של אלקטרון', value: -9.28476430e-24, unit: 'J/T' },
  { code: '20', symbol: 'μn', nameEn: 'Neutron magnetic moment', nameHe: 'מומנט מגנטי של נויטרון', value: -9.6623647e-27, unit: 'J/T' },
  { code: '21', symbol: 'μμ', nameEn: 'Muon magnetic moment', nameHe: 'מומנט מגנטי של מיואון', value: -4.49044807e-26, unit: 'J/T' },
  { code: '22', symbol: 'F', nameEn: 'Faraday constant', nameHe: 'קבוע פאראדיי', value: 96485.3365, unit: 'C/mol' },
  { code: '23', symbol: 'qe', nameEn: 'Elementary charge', nameHe: 'מטען יסודי', value: 1.602176565e-19, unit: 'C' },
  { code: '24', symbol: 'NA', nameEn: 'Avogadro constant', nameHe: 'מספר אבוגדרו', value: 6.02214129e23, unit: 'mol⁻¹' },
  { code: '25', symbol: 'k', nameEn: 'Boltzmann constant', nameHe: 'קבוע בולצמן', value: 1.3806488e-23, unit: 'J/K' },
  { code: '26', symbol: 'Vm', nameEn: 'Molar volume of ideal gas', nameHe: 'נפח מולרי של גז אידיאלי', value: 0.022710953, unit: 'm³/mol' },
  { code: '27', symbol: 'R', nameEn: 'Molar gas constant', nameHe: 'קבוע הגזים האוניברסלי', value: 8.3144621, unit: 'J/(mol·K)' },
  { code: '28', symbol: 'c0', nameEn: 'Speed of light in vacuum', nameHe: 'מהירות האור בריק', value: 299792458, unit: 'm/s' },
  { code: '29', symbol: 'c1', nameEn: 'First radiation constant', nameHe: 'קבוע הקרינה הראשון', value: 3.74177153e-16, unit: 'W·m²' },
  { code: '30', symbol: 'c2', nameEn: 'Second radiation constant', nameHe: 'קבוע הקרינה השני', value: 0.01438777, unit: 'm·K' },
  { code: '31', symbol: 'σ', nameEn: 'Stefan-Boltzmann constant', nameHe: 'קבוע סטפן-בולצמן', value: 5.670373e-8, unit: 'W/(m²·K⁴)' },
  { code: '32', symbol: 'ε0', nameEn: 'Electric constant (vacuum permittivity)', nameHe: 'קבוע הדיאלקטריות בריק', value: 8.854187817e-12, unit: 'F/m' },
  { code: '33', symbol: 'μ0', nameEn: 'Magnetic constant (vacuum permeability)', nameHe: 'קבוע המגנטיות בריק', value: 1.2566370614e-6, unit: 'N/A²' },
  { code: '34', symbol: 'Φ0', nameEn: 'Magnetic flux quantum', nameHe: 'קוונטום שטף מגנטי', value: 2.067833758e-15, unit: 'Wb' },
  { code: '35', symbol: 'g', nameEn: 'Standard acceleration of gravity', nameHe: 'תאוצת הכובד התקנית', value: 9.80665, unit: 'm/s²' },
  { code: '36', symbol: 'G0', nameEn: 'Conductance quantum', nameHe: 'קוונטום המוליכות', value: 7.7480917346e-5, unit: 'S' },
  { code: '37', symbol: 'Z0', nameEn: 'Characteristic impedance of vacuum', nameHe: 'עכבה אופיינית של הריק', value: 376.730313461, unit: 'Ω' },
  { code: '38', symbol: 't', nameEn: 'Celsius temperature (0 °C in K)', nameHe: 'טמפרטורת 0°C בקלווין', value: 273.15, unit: 'K' },
  { code: '39', symbol: 'G', nameEn: 'Newtonian constant of gravitation', nameHe: 'קבוע הכבידה העולמי', value: 6.67384e-11, unit: 'm³/(kg·s²)' },
  { code: '40', symbol: 'atm', nameEn: 'Standard atmosphere', nameHe: 'אטמוספירה תקנית', value: 101325, unit: 'Pa' },
];

// Official Casio fx-991ES PLUS 40 Metric Conversion Commands (20 bidirectional pairs)
export const METRIC_CONVERSIONS: MetricConversion[] = [
  { code: '01', label: 'in ▸ cm', fromUnit: 'in', toUnit: 'cm', convert: (x) => x * 2.54 },
  { code: '02', label: 'cm ▸ in', fromUnit: 'cm', toUnit: 'in', convert: (x) => x / 2.54 },
  { code: '03', label: 'ft ▸ m', fromUnit: 'ft', toUnit: 'm', convert: (x) => x * 0.3048 },
  { code: '04', label: 'm ▸ ft', fromUnit: 'm', toUnit: 'ft', convert: (x) => x / 0.3048 },
  { code: '05', label: 'yd ▸ m', fromUnit: 'yd', toUnit: 'm', convert: (x) => x * 0.9144 },
  { code: '06', label: 'm ▸ yd', fromUnit: 'm', toUnit: 'yd', convert: (x) => x / 0.9144 },
  { code: '07', label: 'mile ▸ km', fromUnit: 'mile', toUnit: 'km', convert: (x) => x * 1.609344 },
  { code: '08', label: 'km ▸ mile', fromUnit: 'km', toUnit: 'mile', convert: (x) => x / 1.609344 },
  { code: '09', label: 'n mile ▸ m', fromUnit: 'n mile', toUnit: 'm', convert: (x) => x * 1852 },
  { code: '10', label: 'm ▸ n mile', fromUnit: 'm', toUnit: 'n mile', convert: (x) => x / 1852 },
  { code: '11', label: 'acre ▸ m²', fromUnit: 'acre', toUnit: 'm²', convert: (x) => x * 4046.8564224 },
  { code: '12', label: 'm² ▸ acre', fromUnit: 'm²', toUnit: 'acre', convert: (x) => x / 4046.8564224 },
  { code: '13', label: 'gal(US) ▸ L', fromUnit: 'gal(US)', toUnit: 'L', convert: (x) => x * 3.785411784 },
  { code: '14', label: 'L ▸ gal(US)', fromUnit: 'L', toUnit: 'gal(US)', convert: (x) => x / 3.785411784 },
  { code: '15', label: 'gal(UK) ▸ L', fromUnit: 'gal(UK)', toUnit: 'L', convert: (x) => x * 4.54609 },
  { code: '16', label: 'L ▸ gal(UK)', fromUnit: 'L', toUnit: 'gal(UK)', convert: (x) => x / 4.54609 },
  { code: '17', label: 'pc ▸ km', fromUnit: 'pc', toUnit: 'km', convert: (x) => x * 3.085677581491367e13 },
  { code: '18', label: 'km ▸ pc', fromUnit: 'km', toUnit: 'pc', convert: (x) => x / 3.085677581491367e13 },
  { code: '19', label: 'km/h ▸ m/s', fromUnit: 'km/h', toUnit: 'm/s', convert: (x) => x / 3.6 },
  { code: '20', label: 'm/s ▸ km/h', fromUnit: 'm/s', toUnit: 'km/h', convert: (x) => x * 3.6 },
  { code: '21', label: 'oz ▸ g', fromUnit: 'oz', toUnit: 'g', convert: (x) => x * 28.349523125 },
  { code: '22', label: 'g ▸ oz', fromUnit: 'g', toUnit: 'oz', convert: (x) => x / 28.349523125 },
  { code: '23', label: 'lb ▸ kg', fromUnit: 'lb', toUnit: 'kg', convert: (x) => x * 0.45359237 },
  { code: '24', label: 'kg ▸ lb', fromUnit: 'kg', toUnit: 'lb', convert: (x) => x / 0.45359237 },
  { code: '25', label: 'atm ▸ Pa', fromUnit: 'atm', toUnit: 'Pa', convert: (x) => x * 101325 },
  { code: '26', label: 'Pa ▸ atm', fromUnit: 'Pa', toUnit: 'atm', convert: (x) => x / 101325 },
  { code: '27', label: 'mmHg ▸ Pa', fromUnit: 'mmHg', toUnit: 'Pa', convert: (x) => x * 133.322387415 },
  { code: '28', label: 'Pa ▸ mmHg', fromUnit: 'Pa', toUnit: 'mmHg', convert: (x) => x / 133.322387415 },
  { code: '29', label: 'hp ▸ kW', fromUnit: 'hp', toUnit: 'kW', convert: (x) => x * 0.7456998715822702 },
  { code: '30', label: 'kW ▸ hp', fromUnit: 'kW', toUnit: 'hp', convert: (x) => x / 0.7456998715822702 },
  { code: '31', label: 'kgf/cm² ▸ Pa', fromUnit: 'kgf/cm²', toUnit: 'Pa', convert: (x) => x * 98066.5 },
  { code: '32', label: 'Pa ▸ kgf/cm²', fromUnit: 'Pa', toUnit: 'kgf/cm²', convert: (x) => x / 98066.5 },
  { code: '33', label: 'kgf·m ▸ J', fromUnit: 'kgf·m', toUnit: 'J', convert: (x) => x * 9.80665 },
  { code: '34', label: 'J ▸ kgf·m', fromUnit: 'J', toUnit: 'kgf·m', convert: (x) => x / 9.80665 },
  { code: '35', label: 'lbf/in² ▸ kPa', fromUnit: 'psi', toUnit: 'kPa', convert: (x) => x * 6.894757293168361 },
  { code: '36', label: 'kPa ▸ lbf/in²', fromUnit: 'kPa', toUnit: 'psi', convert: (x) => x / 6.894757293168361 },
  { code: '37', label: '°F ▸ °C', fromUnit: '°F', toUnit: '°C', convert: (x) => ((x - 32) * 5) / 9 },
  { code: '38', label: '°C ▸ °F', fromUnit: '°C', toUnit: '°F', convert: (x) => (x * 9) / 5 + 32 },
  { code: '39', label: 'J ▸ cal', fromUnit: 'J', toUnit: 'cal', convert: (x) => x / 4.184 },
  { code: '40', label: 'cal ▸ J', fromUnit: 'cal', toUnit: 'J', convert: (x) => x * 4.184 },
];
