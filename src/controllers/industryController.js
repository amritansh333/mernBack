import Industry from "../models/Industry.js";
import { serializeCompatibilityImages } from "../services/images/compatibilityService.js";

const formatIndustry = (industry) => {
  const details = (industry.details || []).map((item) => ({
    product: {
      name: item.product?.name || "",
      use: item.product?.use || [],
      path: item.product?.path || "",
    },
  }));

  return {
    _id: industry._id,
    name: industry.name,
    title: industry.title || industry.name,
    slug: industry.slug,
    subtitle: industry.subtitle,
    intro: industry.intro,
    capabilities: industry.capabilities || [],
    details,
    materials: industry.materials || [],
    standards: industry.standards || [],
    order: industry.order,
    path: industry.path || `/industries/${industry.slug}`,
    description: industry.description || "",
    ...serializeCompatibilityImages(industry, { image: industry.image }),
    seo: industry.seo,
  };
};

// Get all industries
export const getAllIndustries = async (req, res) => {
  try {
    const industries = await Industry.find().sort({ order: 1, name: 1 }).lean();

    const result = industries.map(formatIndustry);

    return res.status(200).json(result);
  } catch (error) {
    console.error("Error fetching industries:", error);

    return res.status(500).json({
      message: "Failed to fetch industries",
      error: error.message,
    });
  }
};

// Get individual industry by slug
export const getIndustryBySlug = async (req, res) => {
  try {
    const { slug } = req.params;

    const industry = await Industry.findOne({ slug }).lean();

    if (!industry) {
      return res.status(404).json({
        message: "Industry not found",
      });
    }

    return res.status(200).json(formatIndustry(industry));
  } catch (error) {
    console.error("Error fetching industry:", error);

    return res.status(500).json({
      message: "Failed to fetch industry",
      error: error.message,
    });
  }
};
