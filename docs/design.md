# Interface design

Use a calm, high-contrast transport interface that puts the next passenger action near the relevant journey details. Start with Inter and Indic script fallbacks such as Noto Sans Devanagari and Noto Sans Gujarati. Use navy `#10243A` for headings, blue `#164FAD` for primary actions, white and `#F4F7FA` for surfaces, green `#166534` for success and red `#B42318` for errors. Validate contrast for each foreground and background pairing during implementation.

| Screen | Layout and interaction |
| --- | --- |
| Landing and discovery | Introduce the service with a journey-planning action. Show labeled station controls, swap, travel date, party size and class. Keep selected values when navigating from results back to the planner. |
| Sign-in and profile | Use short forms, inline field errors, a recovery link and an account menu with language and sign-out controls. |
| Dashboard | Prioritize the next departure, platform, coach, seat and boarding countdown. Offer links to the ticket, station directions and tracking. Provide an empty state with a planner link. |
| Train results | Show departure and arrival side by side, trip duration, stops, fare and seat count. Preserve the search summary and offer sort and filter controls. |
| Seat selection | Show coach tabs, a labeled grid and a legend. Seat buttons announce coach, number, type and availability. List selected seats and running fare near the continue action. |
| Booking and ticket | Review passenger names, seats and itemized INR amounts. Label the demo payment. Provide a printable ticket layout with a text booking reference and visible validity status. |
| Station navigation | Pair a zoomable map with searchable location selectors and step-by-step directions. Show route distance and walking time. A dedicated accessible-route toggle reruns the path search. |
| Tracking | Pair the map with a text stop timeline, ETA, delay and progress. Display the update time and connection status. |
| Assistant | Provide suggested questions, a message field and optional speech controls. Indicate unavailable microphone support and keep text entry available. |

Use a header with primary routes and an account menu. Collapse navigation on narrow screens and allow translated labels to wrap. Use a single column on small screens and side-by-side panels where space permits. Give key controls generous touch targets, keep keyboard focus visible, announce dynamic status changes, respect reduced motion and pair every status color with text or an icon. Check at 320, 768 and 1440 CSS pixels, including keyboard and screen-reader checks of forms, seats and station directions.

See [requirements](prd.md).
