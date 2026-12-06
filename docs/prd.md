# Product requirements

MAHSR Connect is a hackathon passenger companion for the Mumbai–Ahmedabad High-Speed Rail corridor. Passengers currently face a fragmented journey when planning, ticketing, station directions and travel updates are spread across services. The product brings these tasks into one mobile-friendly flow.

## Users and objectives

First-time riders need clear station and boarding instructions. Returning riders need quick access to their bookings and status. Passengers with mobility or language needs need accessible directions, readable screens and alternatives to voice or map interaction. Srajan is the sole developer and owns the demo and its simulated data.

## Passenger journey and acceptance criteria

| Requirement | User story and acceptance |
| --- | --- |
| Account and profile | As a rider, I can register, sign in, recover my password, sign out and manage my profile. Private pages require a session, and a second passenger cannot read my records. |
| Plan and search | I can pick and swap stations, set a date, passenger count and class, and filter or sort results by departure, duration or fare. Invalid station pairs and dates explain what to correct. Results show train number and name, stops, times, capacity and estimated fare. |
| Select seats and book | I can switch coaches and identify window, aisle, accessible, selected and booked seats. Booking collects passenger names, shows a fare breakdown, simulates payment and returns a unique reference. Two overlapping requests for the same seat cannot both succeed. History displays booking status. Where cancellation is enabled, it releases capacity and invalidates tickets. |
| Ticket and dashboard | I can open, download and print a QR ticket with the journey, passenger, coach, seat and platform. Verification reads current validity from an opaque identifier. The dashboard surfaces my upcoming trip, status, boarding countdown and service shortcuts. |
| Station and boarding | I can route between entrances, security, waiting areas, platforms, gates, coach positions, lifts, escalators, toilets, help desks, drinking water, emergency exits and taxi pickup. The accessible option avoids stairs and escalators, reports unavailable routes and provides text directions, distance and duration. Boarding shows gate, platform, coach and seat, includes a ticket shortcut and supports manual demo confirmation. |
| Track and notify | I can see the simulated train position, previous and next stops, progress, speed, ETA and delay. Departure and boarding reminders, platform and gate changes, delays, next-stop events, destination approach and arrival appear consistently across trip screens. |
| Assistant and language | I can ask for my platform, coach, seat, boarding time, nearest toilet, delay, next station, ETA and gate directions. Local answers work independently of optional Gemini. English, Hindi, Marathi and Gujarati are selectable. Speech and microphone input have text fallbacks. |
| Install and use offline | I can install the PWA on supported browsers and open cached public station guidance offline. Booking, ticket verification and tracking clearly show when a connection is required. |

## MVP, quality and future scope

The hackathon MVP demonstrates the complete simulated journey from account creation through destination arrival. Mark schedules, fares, station layouts and tracking as simulated. Keep prices in INR, journey times in Asia/Kolkata and personal data scoped to its owner. Use keyboard navigation, readable focus indicators and WCAG 2.2 AA as the accessibility target. Test the main journey on mobile and desktop. Production railway data, real payment and operational station guidance are outside this demo. Google sign-in and Gemini are optional enhancements subject to configuration and available quotas.

See [design](design.md), [architecture](architecture.md) and [phase roadmap](phase-0-audit.md).
