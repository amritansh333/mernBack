import { createEnquiry as createEnquiryRecord } from "../services/enquiryService.js";

export const createEnquiry = async (req, res) => {
  const enquiry = await createEnquiryRecord(
    req.body,
    req.get("idempotency-key"),
  );

  return res.status(201).json({
    success: true,
    message: "Enquiry submitted successfully",
    enquiryId: enquiry._id,
  });
};
