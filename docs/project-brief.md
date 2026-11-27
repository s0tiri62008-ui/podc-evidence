# PODC Debate Evidence Validation & Contribution Tracking System

I want to build a completely free evidence validation and contribution tracking system for my debate club, PODC, which participates in Stoa Team Policy Debate.

My debate coach sent me the following message:

> Hey someone told me that you're good with AI? I'm interested in creating a system that could check evidence for briefs before it's added. Like it could reject a card that isn't cited well, or doesn't have a tag, forcing the person to fix it before adding it.
>
> Let me know if that's something you'd like to do or could point me the right direction.
>
> It would be really awesome if it also kept track of how many cards each person contributed.

## 1. Existing Workflow

Our club collaboratively researches and creates debate briefs using Google Docs in a shared Google Drive folder.

Our current Drive is organized into:

- 1ACs
- Negative Briefs – In Progress
- Final Mega Briefs – Ready to Print
- Used Briefs Archive
- Novice debate briefs
- Other debate resources

Members divide research responsibilities, contribute evidence cards to specific sections of briefs, and collaboratively develop arguments. Coaches review evidence and leave comments requesting corrections when evidence does not meet our standards.

We already have an established formatting standard that the system should accommodate rather than replace.

## 2. Our Evidence Standards

Based on our club's official formatting template and coach feedback within existing briefs, our standards include:

- Times New Roman formatting.
- Brief titles are 20-point font.
- Argument tags are bold and 12-point font.
- Citations are 10-point font, with black text and blue source hyperlinks.
- Citations include the author's name, relevant credentials, publication date, article or document title, source, website, and access date.
- Author names should generally appear first name before last name.
- If no author is provided, explicitly state "No author provided."
- Relevant descriptions of publishing organizations should be included.
- Evidence should include the entire original paragraph from which the quotation is taken.
- Only the portions intended to be read aloud should be underlined.
- Evidence should use quotation marks.
- Inserted clarifications should use square brackets.

Our briefs also contain headers, footers, contributor names, tables of contents, page numbers, argument categories, impact statements, strategic notes, and analytical arguments.

Not every argument is an evidence card requiring a citation. The system must account for this distinction.

Some existing problems include missing author credentials, incomplete citations, malformed URLs, improperly formatted author names, missing source descriptions, inconsistent formatting, invalid publication dates, and potentially incomplete quotations.

Inspect our actual reference documents to understand these standards in greater detail. Distinguish official requirements from formatting inconsistencies in existing briefs, and clarify any ambiguous requirements with me.

## 3. Primary Objective

I want to create a system that improves the quality, consistency, and accountability of our club's evidence contributions.

Ideally, the system would:

- Automatically validate evidence cards before they are added to shared briefs.
- Reject cards that do not satisfy our evidence requirements.
- Provide clear, actionable feedback explaining what needs to be corrected.
- Allow members to easily correct and resubmit evidence.
- Maintain consistent formatting throughout our briefs.
- Automatically track how many successfully accepted evidence cards each member contributes.
- Allow coaches to easily monitor individual contributions.
- Integrate naturally with our existing Google Drive and Google Docs workflow.
- Preserve our ability to collaboratively research, organize, and develop debate arguments.

Consider additional functionality if it would meaningfully improve the system, but do not add unnecessary features or complexity.

I want to minimize the friction involved in contributing evidence. Members should find the system convenient enough that they actually want to use it, rather than viewing it as an obstacle to doing research.

The coach should be able to manage and monitor the system without needing significant technical knowledge.

## 4. Constraints and Priorities

The entire system must be completely free to operate and maintain under our club's expected usage.

There should be no additional subscriptions, paid hosting, paid API dependencies, or required ongoing expenditures.

Prioritize:

- Simplicity.
- Reliability.
- Ease of use.
- Effective validation.
- Accurate contribution tracking.
- Minimal disruption to existing workflows.
- Low maintenance requirements.
- Long-term sustainability.
- Appropriate privacy and security.

I do not necessarily need a standalone website, and I do not necessarily need AI to perform validation. I am open to any approach that effectively accomplishes the objectives.

You have full freedom to determine the technical architecture, technology stack, interface, validation mechanisms, storage methods, and implementation strategy.

Research and evaluate the available approaches independently. Do not select a particular technology simply because it is popular or familiar.

Consider how validation can actually be enforced without unnecessarily restricting members' ability to collaborate. Account for the possibility that members could bypass a submission system by directly editing Google Docs.

Be realistic about what can be automatically verified versus what requires human judgment. Distinguish between validating citation completeness, verifying source accuracy, and determining whether evidence genuinely supports its argument tag.

Do not compromise evidence integrity by automatically inventing missing information, modifying original quotations, or claiming that evidence has been verified when it has not.

## 5. Reference Documents

Our main club folder:

https://drive.google.com/drive/folders/10PjMRXiRy8vsFwIWHBcUqiUqfppSmziW

Agriculture Policy folder:

https://drive.google.com/drive/folders/1sS0rB_tETYcdyowXbFYmQLMdJFydkg4b

Official brief formatting template:

https://docs.google.com/document/d/1mcfE7o6z49g_qY8hvz1OIUE19kmW-TOATkPWejq9YHE/edit

Catfish Neg — an example of an existing negative brief containing coach corrections and citation inconsistencies:

https://docs.google.com/document/d/14vlCZkzgopCJeh3h_b0-Z4wSwpfLEjl2FGOyA9pSdT4/edit

Cali Forestry Neg — an example of a detailed brief containing argument categories, evidence, impacts, strategic notes, and coach feedback:

https://docs.google.com/document/d/1v9wZXVqj3kO8sY_gEXmyIGCyAMKyZXhSFSQTNc7ueS4/edit

Maintain SQ Subsidies General Neg — an example of evidence cards mixed with non-evidentiary analytical arguments:

https://docs.google.com/document/d/1BHeO-P-v6I8yLqE_odpRKsfB3GGlUwk8hBxMJGRhzNk/edit

Generic Neg Brief — an example of how members divide research responsibilities:

https://docs.google.com/document/d/1T8P6ehTubZmaw0mJiaqM66kFHMCFRX7AYn1L1C07WMk/edit

If you have access to these documents, thoroughly inspect them and other relevant documents in the shared folder before deciding on an approach.

If you cannot access them, tell me what you need me to provide.

## 6. Discovery and Clarification Phase

Before committing to an architecture or beginning implementation, conduct a thorough discovery phase.

Review all the information and reference documents I have provided, identify gaps in your understanding, and ask me as many follow-up questions as necessary to develop the best possible solution.

Do not limit yourself to a predetermined number of questions. I would rather answer numerous meaningful questions upfront than have you build something based on incorrect assumptions that later needs to be redesigned.

Consider asking about:

- Our current research and evidence submission workflow.
- How members currently create and contribute evidence cards.
- Evidence formatting and citation requirements, including exceptions.
- Google Drive organization, ownership, and permissions.
- How members collaboratively create, organize, and edit briefs.
- How evidence validation should be enforced.
- Which issues should result in rejection versus a warning.
- The desired extent of automatic source and quotation verification.
- How individual contributions should be attributed and counted.
- How duplicates, revisions, and deleted evidence should affect contribution totals.
- Coach oversight and administrative preferences.
- The number of members and anticipated submission volume.
- Ease of use and the amount of friction members would tolerate.
- Technical limitations, deployment, and ongoing maintenance.
- How the system should accommodate future debate seasons.

These are suggested areas of inquiry, not an exhaustive list. Independently identify anything else that needs clarification.

For consequential decisions, explain the available options, their advantages and disadvantages, and which option you recommend and why. Do not expect me to make technical decisions without sufficient context.

You may conduct multiple rounds of follow-up questions if my answers introduce new uncertainties or reveal additional requirements.

Do not ask questions that have already been answered or can reliably be resolved by inspecting the provided documents.

Distinguish between confirmed requirements, reasonable assumptions, optional features, and unresolved decisions. If something important remains uncertain, ask rather than silently assuming.

Challenge my assumptions if you identify a simpler, more effective, or more reliable way to accomplish the underlying objective.

## 7. Research, Planning, and Implementation

After completing the discovery phase, research and verify the feasibility of the most promising approaches, including any relevant platform restrictions, free-tier limitations, permission requirements, and integration capabilities.

Determine which approach best satisfies our actual needs rather than prematurely committing to an implementation.

Present your recommended solution, explaining:

- How the system would work from both the student's and coach's perspectives.
- How it would integrate with our existing workflow.
- Why you selected this approach over the alternatives.
- How evidence validation would be enforced.
- How individual contributions would be tracked.
- How the system would remain completely free.
- What limitations or tradeoffs would remain.
- How it would be deployed and maintained.

Do not begin implementation until you have gathered sufficient information, presented your recommended solution, and obtained my approval.

Once approved, build and thoroughly test the system, ensuring that it is reliable, intuitive, maintainable, and ready for actual use by our debate club.

Provide clear setup, deployment, and usage instructions so the coach can understand and operate the system without relying on me for every minor task.

Your goal is not simply to build what I initially envision. Your goal is to understand my coach's underlying problem, determine the best practical solution, and build it.

Exercise independent judgment throughout the process. Do not overengineer this project, but do not sacrifice essential functionality or reliability for simplicity.

Begin by reviewing everything I have provided and conducting the discovery and clarification phase.