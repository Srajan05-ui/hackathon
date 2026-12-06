export const stations = [
  { code: 'BKC', name: 'Mumbai BKC', region: 'Maharashtra' },
  { code: 'THN', name: 'Thane', region: 'Maharashtra' },
  { code: 'SUR', name: 'Surat', region: 'Gujarat' },
  { code: 'BRC', name: 'Vadodara', region: 'Gujarat' },
  { code: 'ADI', name: 'Ahmedabad', region: 'Gujarat' },
  { code: 'SBI', name: 'Sabarmati', region: 'Gujarat' },
]

export const trains = [
  { id: '101', name: 'Corridor Express', depart: '08:00', arrive: '10:07', fare: 2450, seats: 36 },
  { id: '103', name: 'Western Express', depart: '11:15', arrive: '13:40', fare: 2200, seats: 24 },
  { id: '105', name: 'Evening Express', depart: '17:30', arrive: '19:37', fare: 2600, seats: 18 },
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
export const facilities = [
  { name: 'Main entrance', location: 'Ground floor' },
  { name: 'Security checkpoint', location: 'Ground floor' },
  { name: 'Waiting lounge', location: 'Concourse' },
  { name: 'Boarding gate B', location: 'Platform 2' },
  { name: 'Accessible lift', location: 'Near security' },
  { name: 'Toilets and drinking water', location: 'Concourse' },
  { name: 'Help desk', location: 'Main entrance' },
]
export const answers = [
  { question: 'Where is my platform?', answer: `Your sample train departs from platform ${ticket.platform}, through gate ${ticket.gate}.` },
  { question: 'Where is my coach?', answer: `Coach ${ticket.coach} is shown on your sample ticket. Follow the coach signs on platform ${ticket.platform}.` },
  { question: 'Where are the toilets?', answer: 'In this sample station, toilets and drinking water are on the concourse.' },
]
export const stationName = (code: string) => stations.find(station => station.code === code)?.name ?? stations[0].name
export const inr = (value: number) => new Intl.NumberFormat('en-IN', { currency: 'INR', style: 'currency', maximumFractionDigits: 0 }).format(value)
export const demoDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
