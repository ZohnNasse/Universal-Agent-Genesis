# Example: industrial MRO supplies

Customize these illustrative categories during onboarding rather than importing them blindly.

| Category | TaskCode type | Status tag |
|---|---|---|
| General task | T | #needs-check |
| Receiving request | R | #receiving-request |
| Advance receipt | S | #advance-receipt |
| Quotation request | I | #quote-request |
| Head office request | R | #head-office-request |
| Personal | P | #personal |
| Scheduled item/deadline | D | #deadline |

The optional month-code profile uses `TaSZ-XJN18` (T + random aSZ + -X + June JN + 18th). Month codes: JA FE MR AP MY JN JL AU SE OC NO DE. Because the code lacks a year, check TaskCodes and FinishedTasks before issuing. Set `{"taskcode_profile":"month-code"}` in genesis.config.json. The profile permits any uppercase type; customize the pattern if necessary.

| Code | Content | Site/Dept | Requester | Notes |
|---|---|---|---|---|
| TaSZ-XJN18 | Sample task | Sample department | Sample requester | #needs-check |

Example style preferences: no trailing colon, acknowledge uncertainty, concise/formal. Fixed Daily sections may be General, Quotation requests, Receiving requests, Advance receipt, Head office requests, and Personal. Tags are item metadata, not sections.

Example knowledge: Domain-Knowledge/Customer-Name (ordering channels, departments, part rules), Part-Number-Patterns (schemes and examples), Item-Abbreviations (abbreviation to official name).
