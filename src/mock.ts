const corridorStations = [
  { code: 'BKC', name: 'Mumbai BKC', region: 'Maharashtra' },
  { code: 'THN', name: 'Thane', region: 'Maharashtra' },
  { code: 'VR', name: 'Virar', region: 'Maharashtra' },
  { code: 'BOR', name: 'Boisar', region: 'Maharashtra' },
  { code: 'VAPI', name: 'Vapi', region: 'Gujarat' },
  { code: 'BIL', name: 'Bilimora', region: 'Gujarat' },
  { code: 'SUR', name: 'Surat', region: 'Gujarat' },
  { code: 'BH', name: 'Bharuch', region: 'Gujarat' },
  { code: 'BRC', name: 'Vadodara', region: 'Gujarat' },
  { code: 'AN', name: 'Anand/Nadiad', region: 'Gujarat' },
  { code: 'ADI', name: 'Ahmedabad', region: 'Gujarat' },
  { code: 'SBI', name: 'Sabarmati', region: 'Gujarat' },
] as const
export const stations = [...corridorStations]

export const trains = [
  { id: '101', name: 'Corridor Express', depart: '08:00', arrive: '10:07', fare: 2450 },
  { id: '103', name: 'Western Express', depart: '11:15', arrive: '13:40', fare: 2200 },
  { id: '105', name: 'Evening Express', depart: '17:30', arrive: '19:37', fare: 2600 },
]

export const passenger = { name: 'Demo Passenger', email: 'passenger@example.com' }
export const ticket = { reference: 'DEMO-1042', platform: '2', gate: 'B', coach: 'C1', seat: '4A' }
export const coaches = [
  { id: 'C1', occupied: ['1A', '2C', '4D'] },
  { id: 'C2', occupied: ['1D', '3C', '5B'] },
  { id: 'C3', occupied: ['2A', '4B', '5D'] },
]
export const seatRows = [1, 2, 3, 4, 5]
export const seatLetters = ['A', 'B', 'C', 'D']
export const stationName = (code: string) => stations.find(station => station.code === code)?.name ?? stations[0].name
export const inr = (value: number) => new Intl.NumberFormat('en-IN', { currency: 'INR', style: 'currency', maximumFractionDigits: 0 }).format(value)
export const demoDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
