(function (root) {
  "use strict";

  function toCode(value) {
    return value
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60);
  }

  function buildPayload(fields, noticeVersion, submissionId) {
    const working = ["Employed", "Self-employed"].includes(
      fields.employmentStatus,
    ) ||
      (["Student", "Other"].includes(fields.employmentStatus) &&
        fields.currentlyWorking === "Yes");
    const supplemental = {
      employmentStatus: fields.employmentStatus,
      ...(fields.currentlyWorking
        ? { currentlyWorking: fields.currentlyWorking }
        : {}),
      ...(fields.employmentStatusOther
        ? { employmentStatusOther: fields.employmentStatusOther }
        : {}),
      ...(working && fields.workSector ? { workSector: fields.workSector } : {}),
      ...(working && fields.workSectorOther
        ? { workSectorOther: fields.workSectorOther }
        : {}),
      ...(working && fields.incomeRange
        ? { incomeRange: fields.incomeRange }
        : {}),
      ...(working && fields.workNearHome
        ? { workNearHome: fields.workNearHome }
        : {}),
    };

    return {
      submission_id: submissionId,
      basic: {
        first_name: fields.firstName.trim(),
        other_names: fields.otherNames?.trim() || null,
        surname: fields.surname.trim(),
      },
      contact: { phone_raw: fields.phone, community: fields.location.trim() },
      demographics: { date_of_birth: fields.dateOfBirth },
      identity: {
        government_id_type: "GHANA_CARD",
        government_id: fields.ghanaCard,
      },
      employment: working
        ? {
            employment_status: toCode(fields.employmentStatus),
            current_occupation: fields.occupation.trim(),
            sector_code: toCode(fields.workSector),
            work_community:
              fields.workNearHome === "Yes"
                ? fields.location.trim()
                : fields.workLocation.trim(),
          }
        : { employment_status: toCode(fields.employmentStatus) },
      supplemental,
      consent: {
        accepted: true,
        notice_version: noticeVersion,
        signature: { strokes: fields.signature },
      },
      reviewed: true,
      website: fields.website || "",
    };
  }

  const contract = { buildPayload };
  if (typeof module !== "undefined" && module.exports)
    module.exports = contract;
  else root.HappyCollectIntake = contract;
})(typeof window !== "undefined" ? window : globalThis);
