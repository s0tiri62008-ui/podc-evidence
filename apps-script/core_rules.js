/**
 * PODC Evidence — the club standard as rules.
 *
 * checkCard returns { problems, warnings, cite }.
 *   problems  block a brief from being finalized.
 *   warnings  are shown to coaches and students but do not block.
 *
 * The rules judge form only. They cannot tell whether credentials are accurate,
 * whether a source is credible, or whether the evidence supports its tag.
 */

var CLUB_LAYOUT_TEXT = 'Author (credentials), Publication (description), date, “Title.” Accessed date. Link';
var STANDARD_FONT = 'Times New Roman';

function dominantKey(counts) {
  var best = null, n = 0;
  for (var k in counts) if (counts[k] > n) { n = counts[k]; best = k; }
  return best;
}

function offStandardShare(counts, wanted) {
  var total = 0, off = 0;
  for (var k in counts) {
    total += counts[k];
    if (String(k).toLowerCase() !== String(wanted).toLowerCase()) off += counts[k];
  }
  return total ? off / total : 0;
}

/**
 * ctx: { today: {y,m,d}, rosterTags: {sp: true, ...} or null, requireTag: boolean, checkFormat: boolean }
 */
function checkCard(card, ctx) {
  ctx = ctx || {};
  var problems = [], warnings = [];
  function reject(code, msg) { problems.push({ code: code, msg: msg }); }
  function warn(code, msg) { warnings.push({ code: code, msg: msg }); }

  var cite = parseCitation(card.cite.text, card.cite.links);
  var today = ctx.today || todayParts();

  // ----- tag -----
  if (!card.tag || !card.tag.text) {
    reject('tag.missing', 'No tag above this card. Add a bold tag line in a Heading style that says what the evidence shows.');
  } else {
    if (card.sharedTag) warn('tag.shared', 'This card shares its tag with the card above it. Give each card its own tag.');
    if (!card.tag.isHeadingStyle) warn('tag.style', 'The tag is bold text, not a Heading style. Use a Heading style so it appears in the table of contents.');
  }

  // ----- citation -----
  if (cite.layout === 'other') {
    reject('cite.layout', 'The citation is not in the club order. Write it as: ' + CLUB_LAYOUT_TEXT + '.');
  }
  if (cite.layout === 'no-title') {
    reject('title.missing', 'No article or document title in quotation marks.');
  }
  var positional = cite.layout === 'club';

  if (cite.etAl) reject('author.etal', '“et al.” is not allowed. List every author by name.');
  if (cite.lastFirst) {
    reject('author.order', 'The author is written Last, First. Write First Last.');
  } else if (!cite.noAuthor) {
    if (!cite.authors.length) {
      if (positional || cite.layout === 'no-title') {
        reject('author.missing', cite.publication && positional
          ? 'No author named. Name the person who wrote it, or write “No author provided” before “' + cite.publication + '”.'
          : 'No author named. Name the person who wrote it, or write “No author provided”.');
      } else if (startsWithQuoteMark(cite.raw) || /^\W{0,3}https?:/i.test(cite.raw)) {
        reject('author.missing', 'The citation starts with a title or link. Start with the author, or write “No author provided”.');
      }
    } else if (cite.authorLooksLikeOrg) {
      reject('author.org', '“' + cite.authors[0].name + '” is in the author position but does not read as a person’s name. Name the person, or write “No author provided”.');
    }
  }
  if (positional) {
    if (!cite.noAuthor && cite.authors.length && !cite.authorLooksLikeOrg && !cite.credentials.length && !cite.noCredentialsStated) {
      reject('credentials.missing', 'No author credentials. Put them in parentheses right after the author’s name, or write “(No credentials provided)”.');
    }
    if (!cite.publication) {
      reject('publication.missing', 'No publication or organization named after the author.');
    } else {
      var np = publicationNameProblem(cite.publication);
      if (np === 'web-address') reject('publication.name', '“' + cite.publication + '” is a web address. Write the publication’s full name.');
      if (np === 'abbreviation') reject('publication.name', '“' + cite.publication + '” is an abbreviation. Write the publication’s full name.');
      if (!cite.description) {
        reject('description.missing', cite.shortDescription
          ? '“(' + cite.shortDescription + ')” does not describe ' + cite.publication + '. Add a short description of the publication in parentheses after its name.'
          : 'No description of ' + cite.publication + '. Add a short description in parentheses after its name.');
      }
    }
  }

  var pubDateForCompare = null;
  if (cite.pubDate) {
    var dp = dateProblem(cite.pubDate.date, today);
    if (dp) reject('date.impossible', 'The publication date “' + cite.pubDate.raw + '” cannot be right: ' + dp + '.');
    else pubDateForCompare = cite.pubDate.date;
  } else if (!cite.noDateStated) {
    if (positional) {
      reject('date.missing', 'No publication date before the title. Add it, or write “No date provided”.');
    } else if (cite.pubDateElsewhere) {
      var dpe = dateProblem(cite.pubDateElsewhere, today);
      if (dpe) reject('date.impossible', 'The date “' + cite.pubDateElsewhere.raw + '” cannot be right: ' + dpe + '.');
      else pubDateForCompare = cite.pubDateElsewhere;
    } else if (!findDates(cite.raw.split(/\baccess/i)[0], true).length) {
      reject('date.missing', 'No publication date. Add it, or write “No date provided”.');
    }
  }

  if (!cite.accessed) {
    reject('access.missing', 'No access date. End the citation with “Accessed” and the date you opened the source.');
  } else if (!cite.accessed.date) {
    reject('access.unreadable', 'The access date cannot be read. Write it like “Accessed October 20, 2026”.');
  } else {
    var ap = dateProblem(cite.accessed.date, today);
    if (ap) reject('access.impossible', 'The access date “' + cite.accessed.raw + '” cannot be right: ' + ap + '.');
    else if (pubDateForCompare && pubDateForCompare.precision === 'day' && dateNumber(cite.accessed.date) < dateNumber(pubDateForCompare)) {
      warn('access.before', 'The access date is earlier than the publication date. Check both.');
    }
  }

  if (!cite.urls.length) {
    if (cite.brokenLinkText) reject('link.malformed', 'The link in the citation is mistyped (check the “https://” part).');
    else reject('link.missing', 'No link to the source.');
  } else {
    var bad = cite.urls.filter(function (u) { return !isWellFormedUrl(u); });
    if (bad.length) reject('link.malformed', 'The link “' + bad[0].slice(0, 70) + '” is not a working web address.');
    else if (cite.brokenLinkText) reject('link.malformed', 'The link text in the citation is mistyped (check the “https://” part).');
  }

  // ----- contributor tag -----
  if (ctx.requireTag) {
    if (!cite.contributor) {
      reject('contributor.missing', 'No contributor tag. End the citation with “Cut by” and your tag, for example “Cut by SP.”');
    } else if (ctx.rosterTags && !ctx.rosterTags[String(cite.contributor).toLowerCase()]) {
      reject('contributor.unknown', '“Cut by ' + cite.contributor + '” is not a tag on the roster.');
    }
  }

  // ----- quote -----
  if (card.paraphrase) {
    // A cited paraphrase: reported, never counted as a card.
  } else if (!card.quote.text) {
    reject('quote.missing', 'No quoted text under this citation.');
  } else {
    var q = card.quote.text;
    if (card.quote.unmarked || !startsWithQuoteMark(q)) {
      reject('quote.marks', 'The quoted text has no opening quotation mark.');
    } else if (!endsWithQuoteMark(q)) {
      warn('quote.close', 'The quoted text has no closing quotation mark.');
    }
    if (!(card.quote.underlineFrac > 0)) {
      reject('quote.underline', 'Nothing is underlined. Underline the part you will read aloud, even if that is the whole quote.');
    }
    var ell = q.replace(/(?:\.\s?\.\s?\.|…)\s*\[ellipsis in (?:the )?original\]/gi, '');
    if (/\.\s?\.\s?\.|…/.test(ell)) {
      reject('quote.ellipsis', 'The quote contains an ellipsis. Include the whole paragraph and underline what you read. If the ellipsis is in the source itself, write [ellipsis in original] right after it.');
    }
    var firstLetter = q.replace(/^[\s“"«\[\(]+/, '').charAt(0);
    if (firstLetter && firstLetter >= 'a' && firstLetter <= 'z') {
      warn('quote.midsentence', 'The quote starts mid-sentence. Check that the whole paragraph is included.');
    }
    if (card.plainAfterQuote) {
      warn('analysis.italic', 'There is non-italic text after the quote. Put analysis and impacts in italics so they are not read as evidence.');
    }
  }

  // ----- formatting (fixable without touching words) -----
  if (ctx.checkFormat !== false) {
    var fmt = [];
    var parts = [['citation', card.cite.features, 10], ['quote', card.quote.features, 12]];
    if (card.tag && !card.sharedTag) parts.unshift(['tag', card.tag.features, 12]);
    parts.forEach(function (p) {
      var name = p[0], f = p[1], size = p[2];
      if (!f || !f.len) return;
      if (offStandardShare(f.fonts, STANDARD_FONT) > 0.02) fmt.push(name + ' font is not ' + STANDARD_FONT);
      if (offStandardShare(f.sizes, size) > 0.02) fmt.push(name + ' is not ' + size + ' pt');
    });
    if (card.tag && !card.sharedTag && card.tag.features.len && card.tag.features.boldFrac < 0.9) fmt.push('tag is not bold');
    if (card.cite.features.nonBlack > 0) fmt.push('citation text is not black');
    if (fmt.length) warn('format', 'Formatting: ' + fmt.join('; ') + '. “Fix formatting” corrects this without changing any words.');
  }

  return { problems: problems, warnings: warnings, cite: cite };
}
