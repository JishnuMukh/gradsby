# Roadmap

A checked box means someone verified it in this repo. Leave everything else unchecked.

## v1

- [ ] Sample audit opens without a login
- [ ] Read an audit from the popup with `activeTab`
- [ ] Optional access for one campus at a time, with an on-page button
- [ ] Standard, early, extended and custom plans
- [ ] Plan map with "By term" and "By prerequisite" layouts
- [ ] Student-entered prerequisites
- [ ] Cost comparison with Pell, Direct Loan and scholarship notices
- [ ] Export and restore a workspace
- [ ] Delete all saved data from the planner
- [ ] `npm run verify` and `npm run test:e2e` pass
- [x] Course credits and prerequisites looked up on the student's own Degree Works site
- [x] Parser checked against the layout of one real audit page
- [ ] Installed extension run on a real page

## v1.1

- [ ] Adapters for more campuses, each with a synthetic fixture
- [ ] What-if audits
- [ ] Course choice for "choose one from" requirements
- [ ] Summer Pell, once its assumptions can be shown clearly

## v2

- [ ] Compare two majors
- [ ] Aggregate loan and lifetime Pell limits
- [ ] 2027–28 aid rules, with the award year stored on each plan
- [ ] Firefox build

Not planned: accounts, a server, campus login automation, course registration, or predictions of grades
or admission.

## Chrome Web Store checklist

Recheck each limit in the developer dashboard on release day.

Package:

- [ ] `npm run zip` from a clean checkout
- [ ] Version raised in `package.json`
- [ ] Built manifest lists only `activeTab`, `scripting`, `storage` and optional `https://*.edu/*`
- [ ] No remote code, source maps with private paths, keys or fixtures in the archive

Listing:

- [ ] Name is 75 characters or fewer. "Gradsby: Degree Planner for Degree Works" is 40
- [ ] Summary is 132 characters or fewer. The current one is 123
- [ ] Listing says it is not affiliated with Ellucian or any university, and uses no Ellucian or campus
      logo
- [ ] Description matches what the build does

Images:

- [ ] Icons at 16, 32, 48 and 128px. The 128px icon has 96px artwork and 16px transparent padding
- [ ] One to five screenshots at 1280 × 800, sample data only
- [ ] Small promo tile at 440 × 280

Privacy tab:

- [x] Public privacy policy URL, with a contact in PRIVACY.md
- [ ] Single purpose: plan the remaining semesters of a degree from a degree audit and compare their
      cost
- [ ] `activeTab`: reads the audit in the current tab after the student clicks the button in the popup,
      and asks the same site for the credits and prerequisites of the courses still needed
- [ ] `scripting`: runs the bundled audit reader in that tab, and registers it on a campus the student
      allowed
- [ ] `storage`: keeps the audit, plan and cost settings on the device
- [ ] Optional `https://*.edu/*`: campuses host Degree Works on their own domains. The student approves
      one campus at a time, and nothing is granted at install
- [ ] Remote code: none
- [ ] Data-use disclosures reviewed. The extension handles education and financial details on the
      device, so decide which categories apply using the current program policies
- [ ] Limited-use certifications read and accepted by the account owner

Account:

- [ ] One-time $5 developer fee paid
- [ ] Contact email verified and two-step verification on
