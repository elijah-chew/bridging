/* Interest areas shared by the cut-off explorer filter and the pathway matcher. */
globalThis.HeInterests = (function () {
  /* Nearby fields, not exact titles. A course can sit under more than one interest. */
  const INTERESTS = [
    { id: "law", label: "Law", keys: [/\blaw\b/i] },
    { id: "business", label: "Entrepreneurship & business", keys: [/business/i, /enterprise/i, /entrepreneur/i, /international trade/i, /real estate/i] },
    { id: "marketing", label: "Marketing", keys: [/market/i, /consumer insight/i, /communication/i, /mass comm/i, /\bevent/i] },
    { id: "finance", label: "Finance & accounting", keys: [/account/i, /financ/i, /bank/i, /fund management/i] },
    { id: "computing", label: "Computing, AI & data", keys: [/comput/i, /\bit\b/i, /\bict\b/i, /inform/i, /\bdata\b/i, /\bai\b/i, /artificial/i, /cloud/i, /analytics/i] },
    { id: "cyber", label: "Cybersecurity", keys: [/cyber/i, /security/i, /forensic/i] },
    { id: "design", label: "Design", keys: [/(?<!eco-)design/i, /visual communication/i] },
    { id: "games", label: "Games", keys: [/game/i] },
    { id: "media", label: "Media, film & content", keys: [/media/i, /film/i, /animation/i, /visual effect/i, /sonic/i, /\bvideo\b/i, /motion/i] },
    { id: "architecture", label: "Architecture & spaces", keys: [/architect/i, /interior/i, /landscape/i, /spatial/i, /built environment/i, /facilit/i] },
    { id: "engineering", label: "Engineering", keys: [/engineer/i, /mechatronic/i, /robot/i, /automation/i, /manufactur/i] },
    { id: "aerospace", label: "Aerospace & aviation", keys: [/aero/i, /aviation/i] },
    { id: "science", label: "Science & biotech", keys: [/^science(\s|\/|$)/i, /common science/i, /biolog/i, /biomed/i, /biotech/i, /chem/i, /pharma/i, /molecular/i, /nano/i, /food science/i, /marine science/i] },
    { id: "health", label: "Healthcare & nursing", keys: [/nurs/i, /optometr/i, /oral health/i, /health/i, /community care/i, /gerontol/i, /veterinar/i, /biomedical/i, /pharma/i] },
    { id: "psychology", label: "Psychology & people", keys: [/psycholog/i, /social work/i, /community development/i, /gerontol/i, /early childhood/i, /human resource/i] },
    { id: "hospitality", label: "Hospitality, food & tourism", keys: [/hospitality/i, /hotel/i, /tourism/i, /culinary/i, /\bfood\b/i, /restaurant/i, /beverage/i, /leisure/i] },
    { id: "sports", label: "Sports & wellness", keys: [/sport/i, /wellness/i, /outdoor/i, /exercise/i, /coaching/i] },
    { id: "environment", label: "Environment & sustainability", keys: [/environment/i, /sustainab/i, /marine science/i, /water technology/i, /horticult/i, /green technology/i] },
    { id: "education", label: "Education & early childhood", keys: [/education/i, /early childhood/i, /early education/i] },
    { id: "logistics", label: "Logistics, trade & maritime", keys: [/logistic/i, /supply chain/i, /maritime/i, /marine/i, /offshore/i, /international trade/i] },
    { id: "arts", label: "Arts", keys: [/\barts\b/i, /chinese studies/i, /tamil studies/i] },
    { id: "beauty", label: "Beauty & cosmetics", keys: [/perfum/i, /cosmetic/i] },
  ];

  function courseHay(row) {
    return `${row.course || ""} ${row.stream || ""}`;
  }

  function interestById(id) {
    return INTERESTS.find((item) => item.id === id) || null;
  }

  function matchesInterest(row, interestId) {
    const interest = interestById(interestId);
    if (!interest) return true;
    const hay = courseHay(row);
    return interest.keys.some((re) => re.test(hay));
  }

  /** Ids of every interest area a course sits under. */
  function interestsFor(row) {
    const hay = courseHay(row);
    return INTERESTS.filter((item) => item.keys.some((re) => re.test(hay))).map((item) => item.id);
  }

  return { INTERESTS, courseHay, interestById, matchesInterest, interestsFor };
})();
