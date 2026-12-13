# FlipVault

Mobile-first inventory, profit ledger, and proof-pack tracker for solo gaming-account reselling.

## Language

**Deal**:
A single holding record for one gaming account from acquisition through one terminal outcome (`In Stock`, `Sold`, `Traded`, or `Refunded`).
_Avoid_: Account, flip, listing, item

**Capital Cycle**:
The end-to-end cash journey from an initial purchase (`capital origin`) across any intermediate traded **Deals** until final cash exit (`Sold` or `Refunded`).
_Avoid_: Flip duration, holding period

**Active Pipeline**:
The total projected net profit across all currently `In Stock` **Deals** if each sells at its target sell price.
_Avoid_: Potential revenue, inventory value

**Owner Chain**:
The ordered provenance list of account holders for a **Deal**, from the first original owner through the current seller.
_Avoid_: Seller list, history chain

**Proof Pack**:
The bundle of untouched verification media (skin showcase, WTR email, receipts, prior middleman chat) and public-safe summary attached to a **Deal**.
_Avoid_: Attachments, media folder

**Field-Visibility Boundary**:
The redaction rule separating what stays private to the owner (cost, fees, profit, bound email) from what appears in a **Middleman Handover** versus public buyer **Proof Packs**.
_Avoid_: Privacy settings, permissions

**Saved Middleman**:
A frequently used group-admin middleman (name and Facebook profile link) stored once in workspace settings for one-tap reuse on **Deals**.
_Avoid_: Official MM list, MM preset, admin contact

**Acquisition Middleman**:
The optional Facebook profile link of the middleman who handled the buy or trade transaction where the owner acquired a **Deal**.
_Avoid_: Midman used, buy MM, transaction admin

**Middleman Handover**:
The private Messenger provenance block for a **Deal**, containing its Riot login username, ordinal **Owner Chain** Facebook links, and **Acquisition Middleman** link when recorded.
_Avoid_: MM text, GC template, handover message

**Public Account Number**:
The buyer-facing listing number (for example, `Account #12`) derived from a **Deal**'s internal code (`FV-012`) for Facebook single- and multi-account captions.
_Avoid_: Public ID, listing tag, pic number
