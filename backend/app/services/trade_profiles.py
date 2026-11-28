"""Shared field schemas, extraction vocabularies, checklists, and safety policies for all 5 trades."""

from dataclasses import dataclass
import re
from typing import Any, Dict, List, Optional, Tuple


@dataclass(frozen=True)
class KnowledgeFieldSpec:
    """Definition of a single capture field in a trade knowledge model."""

    key: str
    label: str
    required: bool
    question_en: str
    question_te: Optional[str] = None
    question_hi: Optional[str] = None
    clarification_en: str = ""


CARPENTRY_FIELDS: Tuple[KnowledgeFieldSpec, ...] = (
    KnowledgeFieldSpec(
        key="work_type",
        label="Type of Carpentry Work",
        required=True,
        question_en="What type of carpentry work is this (door frame, window shutter, cabinet fitting, mortise joinery, roof truss, or furniture repair)?",
        question_te="ఇది ఏ రకమైన కార్పెంటరీ పని (తలుపు ఫ్రేమ్, క్యాబినెట్, కీలు అమరిక లేదా ఫర్నిచర్ మరమ్మతు)?",
        question_hi="यह किस प्रकार का बढ़ईगीरी कार्य है (दरवाज़ा फ्रेम, कैबिनेट फिटिंग, जोड़ या फर्नीचर मरम्मत)?",
        clarification_en="Specify whether the job is new fabrication, door/shutter hanging, cabinet hardware repair, or structural joinery.",
    ),
    KnowledgeFieldSpec(
        key="wood_material",
        label="Material & Wood Type",
        required=True,
        question_en="Which wood species or engineered board is used (teak, sal, pine, marine ply, MDF, blockboard, laminate)?",
        question_te="ఇందులో ఏ రకమైన కలప లేదా ప్లైవుడ్ (టేకు, మడ్డి/సాల్, మెరైన్ ప్లై, MDF, బ్లాక్‌బోర్డ్) ఉపయోగించారు?",
        question_hi="इसमें कौन सी लकड़ी या बोर्ड (सागौन, साल, पाइन, मरीन प्लाई, MDF, ब्लॉकबोर्ड) उपयोग हुआ है?",
        clarification_en="State the timber species, plywood grade, or laminate/veneer sheet involved.",
    ),
    KnowledgeFieldSpec(
        key="dimensions_measurements",
        label="Dimensions & Measurements",
        required=True,
        question_en="What are the exact board thickness, cut length, clearance gap, or plumb/level measurements?",
        question_te="కొలతలు, మందం, పొడవు లేదా ఖాళీ గ్యాప్ (mm లేదా అంగుళాల్లో) ఎంత ఉన్నాయి?",
        question_hi="सटीक मोटाई, लंबाई, क्लीयरेंस गैप या प्लंब/लेवल माप (mm या इंच में) क्या हैं?",
        clarification_en="Give thickness, width/height, hinge inset, or door clearance gap in mm or inches.",
    ),
    KnowledgeFieldSpec(
        key="joint_construction",
        label="Joint Type & Construction Method",
        required=True,
        question_en="Which joint type and fastening method is used (mortise and tenon, dovetail, butt, dado, dowel, concealed hinge, or screws)?",
        question_te="ఏ రకమైన జాయింట్ మరియు బిగింపు పద్ధతి (మోర్టైజ్-టెనాన్, డోవెల్, బట్ జాయింట్, హింజ్) ఉపయోగించారు?",
        question_hi="कौन सा जोड़ और फास्टनिंग तरीका (मॉर्टाइज-टेनन, डोवेल, बट जॉइंट, हिंज) इस्तेमाल किया गया?",
        clarification_en="Specify the wood joint style and fasteners or adhesives.",
    ),
    KnowledgeFieldSpec(
        key="problem_description",
        label="Observed Defect or Problem",
        required=True,
        question_en="What defect, misalignment, binding, or structural damage was reported or observed?",
        question_te="మీరు గమనించిన లోపం, అతుకు వదులు లేదా తలుపు రాపిడి సమస్య ఏమిటి?",
        question_hi="कौन सी खराबी, टेढ़ापन, घिसाव या ढीलापन देखा गया?",
        clarification_en="Describe the visible defect or fitting issue clearly.",
    ),
    KnowledgeFieldSpec(
        key="symptoms",
        label="Observed Symptoms & Fit Issues",
        required=True,
        question_en="What physical symptoms appear (swelling, binding at latch, warping, split grain, stripped screw holes, squeaking)?",
        question_te="కనిపిస్తున్న లక్షణాలు ఏమిటి (వాపు, తాళం సరిపోకపోవడం, వంకర, చీలిక)?",
        question_hi="क्या लक्षण दिख रहे हैं (सूजन, कुंडी न लगना, मुड़ना, दरार, स्क्रू ढीले होना)?",
        clarification_en="Detail binding points, moisture swelling, crack location, or wobble.",
    ),
    KnowledgeFieldSpec(
        key="diagnostic_observations",
        label="Inspection Observations",
        required=False,
        question_en="What did square, spirit-level, moisture, or hinge checks show before cutting or planing?",
        question_te="ప్లానింగ్ లేదా కటింగ్ ముందు స్క్వేర్, లెవెల్ లేదా కీలు తనిఖీలో ఏమి కనిపించింది?",
        question_hi="कटिंग या रंदा चलाने से पहले ट्राई-स्क्वायर, लेवल या कब्ज़ा जांच में क्या मिला?",
    ),
    KnowledgeFieldSpec(
        key="possible_causes",
        label="Common / Suspected Causes",
        required=False,
        question_en="What underlying cause is suspected (seasonal moisture swelling, unseasoned timber, wrong pilot hole size, frame plumb shift)?",
        question_te="ఈ లోపానికి మీరు అనుమానిస్తున్న కారణాలు (తేమ, పచ్చి కలప, తప్పు స్క్రూ) ఏమిటి?",
        question_hi="इस खराबी के संभावित कारण क्या लगते हैं (नमी से फूलना, कच्ची लकड़ी, गलत पायलट होल)?",
    ),
    KnowledgeFieldSpec(
        key="confirmed_findings",
        label="Confirmed Findings",
        required=False,
        question_en="What defect or cause was physically confirmed after inspection (for example, stripped mortise or bowed stile)?",
        question_te="తనిఖీ తర్వాత ఖచ్చితంగా నిర్ధారించిన లోపం ఏమిటి?",
        question_hi="जांच के बाद कौन सी खराबी पक्की कन्फर्म हुई?",
    ),
    KnowledgeFieldSpec(
        key="tools_and_equipment",
        label="Carpentry Tools & Equipment",
        required=True,
        question_en="Which hand tools, power tools, measuring gauges, and clamps are required?",
        question_te="ఈ పనికి ఏ రంపం, ప్లేనర్, చిసెల్, ట్రై-స్క్వేర్, క్లాంప్‌లు మరియు డ్రిల్ బిట్‌లు అవసరం?",
        question_hi="इस काम के लिए कौन से आरी, रंदा, छेनी, क्लैंप, ड्रिल या मापने के औजार चाहिए?",
        clarification_en="List specific saws, planes, chisels, routers, bits, and clamping equipment.",
    ),
    KnowledgeFieldSpec(
        key="work_steps",
        label="Work & Repair Procedure",
        required=True,
        question_en="Walk step-by-step through the marking, cutting, fitting, or repair sequence.",
        question_te="మార్కింగ్, కటింగ్, జాయింట్ అమరిక మరియు మరమ్మతు దశలను వరుసగా చెప్పండి.",
        question_hi="मार्किंग, कटिंग, फिटिंग और मरम्मत की चरण-दर-चरण प्रक्रिया बताएं।",
        clarification_en="Describe the exact carpentry workflow in order.",
    ),
    KnowledgeFieldSpec(
        key="finishing_treatment",
        label="Finishing, Sealing & Surface Treatment",
        required=True,
        question_en="What sanding grit, edge-banding, anti-termite treatment, primer, or polish/sealant finishes the surface?",
        question_te="శాండింగ్ గ్రిట్, ఎడ్జ్ బ్యాండింగ్, టెర్మైట్ ట్రీట్‌మెంట్ లేదా వార్నిష్/పాలిష్ ఏమి వేయాలి?",
        question_hi="सैंडिंग ग्रिट, दीमक-रोधी कोट, प्राइमर, एज-बैंडिंग या पॉलिश/सीलर की क्या प्रक्रिया है?",
        clarification_en="Specify sanding progression, protective sealing against moisture/borers, or topcoat.",
    ),
    KnowledgeFieldSpec(
        key="safety_precautions",
        label="Power-Tool, Dust & PPE Safety",
        required=True,
        question_en="What power-tool guards, push sticks, workpiece clamping, dust mask/respirator, and eye/ear PPE are mandatory?",
        question_te="బ్లేడ్ గార్డ్, క్లాంపింగ్, డస్ట్ మాస్క్, సేఫ్టీ గ్లాసెస్ వంటి భద్రతా నియమాలు ఏమిటి?",
        question_hi="ब्लेड गार्ड, पुश-स्टिक, क्लैंपिंग, डस्ट मास्क और आंखों/कानों के लिए कौन सा PPE जरूरी है?",
        clarification_en="Include blade/bit guards, secure clamping, sawdust N95 protection, and eye/ear protection.",
    ),
    KnowledgeFieldSpec(
        key="post_work_verification",
        label="Verification & Maintenance Check",
        required=True,
        question_en="How do you verify squareness, latch clearance, smooth movement, and advise future moisture care?",
        question_te="పని పూర్తయిన తర్వాత లెవెల్, డోర్ స్వింగ్, ఖాళీ గ్యాప్ మరియు నిర్వహణ సూచనలను ఎలా తనిఖీ చేస్తారు?",
        question_hi="काम पूरा होने पर चौकोरपन, कब्ज़े की चाल, गैप और रखरखाव की जांच कैसे करते हैं?",
        clarification_en="Explain the dimensional/swing test and preventive wood/hardware maintenance advice.",
    ),
)


PLUMBING_FIELDS: Tuple[KnowledgeFieldSpec, ...] = (
    KnowledgeFieldSpec(
        key="plumbing_system_location",
        label="Plumbing System & Location",
        required=True,
        question_en="Where is the plumbing line or fixture located (bathroom, kitchen sink, overhead tank, borewell riser, inspection chamber, or concealed wall)?",
        question_te="ప్లంబింగ్ లైన్ లేదా ఫిక్స్‌చర్ ఎక్కడ ఉంది (బాత్రూమ్, కిచెన్ సింక్, ట్యాంక్ లైన్, గోడ లోపలి పైప్)?",
        question_hi="प्लंबिंग लाइन या फिटिंग कहाँ स्थित है (बाथरूम, किचन सिंक, ओवरहेड टैंक, छिपी दीवार लाइन)?",
        clarification_en="State the exact zone, floor, shaft, or fixture connection.",
    ),
    KnowledgeFieldSpec(
        key="pipe_material_diameter",
        label="Pipe Material & Diameter",
        required=True,
        question_en="What pipe material and nominal diameter are installed (CPVC, uPVC, PPR, GI, CI, or copper; 15mm/1/2\", 20mm/3/4\", 25mm/1\", 110mm/4\")?",
        question_te="పైపు మెటీరియల్ (CPVC, uPVC, PPR, GI) మరియు సైజు (mm లేదా అంగుళాలు) ఏమిటి?",
        question_hi="पाइप किस सामग्री (CPVC, uPVC, PPR, GI) का है और इसका व्यास (mm या इंच) क्या है?",
        clarification_en="Specify pipe type (CPVC/uPVC/GI/PPR) and diameter.",
    ),
    KnowledgeFieldSpec(
        key="supply_drainage_type",
        label="Water Supply / Drainage Type",
        required=True,
        question_en="Is this a cold supply, hot-water geyser line, pressurized pump line, greywater drain, or soil stack?",
        question_te="ఇది చల్లటి నీటి లైన్, వేడి నీటి గీజర్ లైన్, పంప్ ప్రెషర్ లైన్ లేదా డ్రైనేజీ లైన్?",
        question_hi="यह ठंडे पानी की सप्लाई, गर्म गीज़र लाइन, प्रेशर पंप लाइन या ड्रेनेज/सॉइल पाइप है?",
        clarification_en="Clarify whether it carries pressurized cold/hot supply water or gravity waste/soil drainage.",
    ),
    KnowledgeFieldSpec(
        key="problem_description",
        label="Observed Leakage or Blockage",
        required=True,
        question_en="What leakage, blockage, pressure loss, or backflow fault was observed?",
        question_te="కనిపిస్తున్న లీకేజీ, బ్లాకేజ్, తక్కువ ప్రెషర్ లేదా వాసన సమస్య ఏమిటి?",
        question_hi="कौन सा रिसाव, रुकावट, कम प्रेशर या बैकफ्लो देखा गया?",
        clarification_en="Describe where water/waste is leaking, backing up, or losing flow.",
    ),
    KnowledgeFieldSpec(
        key="fittings_components",
        label="Fittings & Components",
        required=True,
        question_en="Which fittings, valves, seals, or traps are involved (angle cock, ball valve, brass FTA/MTA elbow, union, P-trap, washer, flange)?",
        question_te="ఇందులో ఏ వాల్వ్, ఎల్బో, యూనియన్, ఫ్లేంజ్ లేదా ట్రాప్ భాగాలు ఉన్నాయి?",
        question_hi="इसमें कौन से वाल्व, एल्बो, यूनियन, वाशर या ट्रैप पार्ट शामिल हैं?",
        clarification_en="Name the valve, coupling, trap, or gasket component.",
    ),
    KnowledgeFieldSpec(
        key="symptoms",
        label="Observed Symptoms",
        required=True,
        question_en="What visible signs appear (continuous drip at thread, damp wall patch, slow drain gurgle, sewer odor, water hammer)?",
        question_te="గోడ తేమ, చుక్కలుగా నీరు కారడం, నెమ్మదిగా డ్రెయిన్ లేదా శబ్దం వంటి లక్షణాలు ఏమిటి?",
        question_hi="क्या लक्षण दिख रहे हैं (टपकना, दीवार पर सीलन, धीमी निकासी, बदबू या हैमरिंग)?",
        clarification_en="State the flow, drip, dampness, or odor pattern.",
    ),
    KnowledgeFieldSpec(
        key="diagnostic_observations",
        label="Diagnostic Observations",
        required=False,
        question_en="What did valve shutoff, trap cleanout, or line pressure inspection show?",
        question_te="వాల్వ్ ఆపివేసి చూసినప్పుడు లేదా ట్రాప్ పరిశీలించినప్పుడు ఏమి కనిపించింది?",
        question_hi="आइसोलेशन वाल्व बंद करने या ट्रैप जांचने पर क्या पता चला?",
    ),
    KnowledgeFieldSpec(
        key="possible_causes",
        label="Possible Causes (Suspected)",
        required=False,
        question_en="What possible causes are suspected (split gasket, insufficient solvent cure, grease/scale clog, cracked brass insert)?",
        question_te="ఈ సమస్యకు సంభావ్య కారణాలు (పాడైన వాషర్, సాల్వెంట్ గ్యాప్, కొవ్వు పేరుకుపోవడం) ఏమిటి?",
        question_hi="इसके संभावित कारण क्या लगते हैं (कटा वाशर, कम सॉल्वेंट, ग्रीस/स्केल ब्लॉकेज)?",
    ),
    KnowledgeFieldSpec(
        key="confirmed_findings",
        label="Confirmed Findings",
        required=False,
        question_en="What damaged joint, worn cartridge, or obstruction was physically confirmed after opening?",
        question_te="విప్పిన తర్వాత ఖచ్చితంగా నిర్ధారించిన లోపం ఏమిటి?",
        question_hi="खोलने के बाद कौन सी खराबी या ब्लॉकेज पक्का कन्फर्म हुई?",
    ),
    KnowledgeFieldSpec(
        key="tools_and_equipment",
        label="Plumbing Tools & Consumables",
        required=True,
        question_en="Which pipe wrenches, cutters, chamfer tools, drain auger, Teflon tape, or primer/solvent cement are required?",
        question_te="పైప్ రెంచ్, కట్టర్, డ్రెయిన్ ఆగర్, టెఫ్లాన్ టేప్ లేదా సాల్వెంట్ సిమెంట్ వంటివి ఏమి కావాలి?",
        question_hi="पाइप रिंच, कटर, ऑगर, टेफ्लॉन टेप, प्राइमर या सॉल्वेंट सीमेंट जैसे कौन से टूल चाहिए?",
        clarification_en="List tools plus pipe sealants/primers matched to pipe material (CPVC vs uPVC).",
    ),
    KnowledgeFieldSpec(
        key="repair_steps",
        label="Inspection & Repair Procedure",
        required=True,
        question_en="Walk step-by-step through isolating, cleaning, jointing/clearing, and setting cure time.",
        question_te="వాల్వ్ ఆపడం నుండి శుభ్రం చేసి జాయింట్/రిపేర్ చేయడం వరకు దశలవారీగా చెప్పండి.",
        question_hi="सप्लाई बंद करने से लेकर सफाई, जॉइंट बनाने या ब्लॉकेज खोलने के चरण बताएं।",
        clarification_en="Provide sequential repair actions including solvent cure wait times if applicable.",
    ),
    KnowledgeFieldSpec(
        key="safety_precautions",
        label="Safety Precautions & Isolation",
        required=True,
        question_en="What precautions cover hot-water pressure draining, chemical/solvent fumes, confined manholes, and isolating nearby electrical geyser/pump circuits?",
        question_te="వేడి నీటి ప్రెషర్ తగ్గించడం, కెమికల్ పొగలు, మ్యాన్‌హోల్ గ్యాస్ మరియు సమీప ఎలక్ట్రికల్ గీజర్/పంప్ ఆపడం వంటి జాగ్రత్తలు ఏమిటి?",
        question_hi="गर्म पानी के प्रेशर, केमिकल/सॉल्वेंट धुएं, कन्फाइंड मैनहोल और पास के गीज़र/पंप बिजली बंद करने की सुरक्षा क्या है?",
        clarification_en="Mention main shutoff/depressurizing hot water, chemical/confined-space safety, and electrical isolation near wet areas.",
    ),
    KnowledgeFieldSpec(
        key="testing_verification",
        label="Testing & Verification",
        required=True,
        question_en="How do you pressure-test, check dry tissue around joints, and verify drainage flow without leaks?",
        question_te="జాయింట్ల దగ్గర లీక్ లేదని మరియు ప్రెషర్ టెస్ట్ సరిగా ఉందని ఎలా నిర్ధారిస్తారు?",
        question_hi="जॉइंट सूखे रहने, प्रेशर होल्ड और सही ड्रेनेज फ्लो की जांच कैसे करते हैं?",
        clarification_en="Describe pressure hold / flow verification and cure inspection.",
    ),
    KnowledgeFieldSpec(
        key="preventive_maintenance",
        label="Preventive Maintenance",
        required=False,
        question_en="What routine strainer cleaning, valve cycling, or chemical avoidance helps prevent recurrence?",
        question_te="మళ్లీ రాకుండా ట్రాప్/ఫిల్టర్ క్లీనింగ్ మరియు వాల్వ్ నిర్వహణ సూచనలు ఏమిటి?",
        question_hi="दोबारा समस्या न आए इसके लिए स्ट्रेनर सफाई या रखरखाव के क्या सुझाव हैं?",
    ),
)


WELDING_FIELDS: Tuple[KnowledgeFieldSpec, ...] = (
    KnowledgeFieldSpec(
        key="fabrication_task",
        label="Fabrication or Repair Task",
        required=True,
        question_en="What fabrication or structural repair task is being performed (gate frame, stair railing, gusset bracket, chassis crack, pipe flange)?",
        question_te="ఇది ఏ వెల్డింగ్ లేదా ఫాబ్రికేషన్ పని (గేటు ఫ్రేమ్, రెయిలింగ్, బ్రాకెట్, చాసిస్ క్రాక్, పైప్ ఫ్లేంజ్)?",
        question_hi="यह कौन सा वेल्डिंग या फैब्रिकेशन कार्य है (गेट फ्रेम, रेलिंग, ब्रैकेट, चेसिस दरार, पाइप फ्लैंज)?",
        clarification_en="Describe the structure or welded assembly under fabrication or repair.",
    ),
    KnowledgeFieldSpec(
        key="base_material_thickness",
        label="Base Material & Thickness",
        required=True,
        question_en="What base metal and thickness is used (mild steel, galvanized MS, SS 304, cast iron, aluminum; thickness in mm or gauge)?",
        question_te="బేస్ మెటల్ రకం (MS, GI, SS, కాస్ట్ ఐరన్) మరియు మందం (mm లేదా గేజ్) ఎంత?",
        question_hi="बेस मेटल (माइल्ड स्टील, GI, SS, कास्ट आयरन) और मोटाई (mm या गेज) क्या है?",
        clarification_en="Specify metal alloy and thickness (e.g., 3mm MS square tube, 6mm MS plate).",
    ),
    KnowledgeFieldSpec(
        key="joint_position",
        label="Joint Type & Welding Position",
        required=True,
        question_en="What joint design and welding position apply (butt, T/fillet, lap, corner; flat 1G/1F, horizontal 2F, vertical 3G, overhead 4G)?",
        question_te="జాయింట్ రకం (బట్, ఫిల్లెట్, ల్యాప్) మరియు వెల్డింగ్ పొజిషన్ (ఫ్లాట్, వర్టికల్, ఓవర్‌హెడ్) ఏమిటి?",
        question_hi="जॉइंट का प्रकार (बट, टी/फिलेट, लैप) और वेल्डिंग पोज़िशन (फ्लैट, वर्टिकल, ओवरहेड) क्या है?",
        clarification_en="State the joint geometry and weld orientation.",
    ),
    KnowledgeFieldSpec(
        key="welding_process_equipment",
        label="Welding Process & Equipment",
        required=True,
        question_en="Which welding process, machine setup, and amperage/polarity range are used (SMAW/stick, MIG/CO2, TIG, oxy-acetylene)?",
        question_te="ఏ వెల్డింగ్ విధానం (ఆర్క్/SMAW, MIG, TIG, గ్యాస్), మెషిన్ మరియు ఆంప్స్/పోలారిటీ వాడుతున్నారు?",
        question_hi="कौन सी वेल्डिंग प्रक्रिया (SMAW/आर्क, MIG, TIG, गैस), मशीन और करंट (Amps) उपयोग हो रही है?",
        clarification_en="Name the welding process (SMAW/MIG/TIG/Oxy-Fuel) and key machine settings.",
    ),
    KnowledgeFieldSpec(
        key="electrode_filler",
        label="Electrode or Filler Material",
        required=False,
        question_en="Which electrode rod, filler wire, diameter, or shielding gas applies (E6013 2.5mm, E7018 3.15mm, ER70S-6, Argon/CO2)?",
        question_te="ఏ ఎలక్ట్రోడ్ రాడ్ (E6013, E7018), ఫిల్లర్ వైర్ లేదా షీల్డింగ్ గ్యాస్ ఉపయోగిస్తున్నారు?",
        question_hi="कौन सा इलेक्ट्रोड (E6013, E7018), फिलर वायर या शील्डिंग गैस इस्तेमाल हो रही है?",
    ),
    KnowledgeFieldSpec(
        key="problem_description",
        label="Observed Defect or Structural Failure",
        required=True,
        question_en="What structural crack, distortion, weld defect, or fit-up gap needs correction?",
        question_te="కనిపిస్తున్న వెల్డ్ లోపం, క్రాక్, బెండ్ లేదా జాయింట్ సమస్య ఏమిటి?",
        question_hi="कौन सी वेल्ड खराबी, दरार, विरूपण (distortion) या गैप की समस्या है?",
        clarification_en="Describe the observed weld failure or fabrication problem clearly.",
    ),
    KnowledgeFieldSpec(
        key="symptoms",
        label="Observed Weld & Inspection Symptoms",
        required=True,
        question_en="What symptoms appeared (porosity pinholes, slag inclusion, undercut, burn-through, cracking, bowing/distortion)?",
        question_te="పోరోసిటీ రంధ్రాలు, స్లాగ్, అండర్‌కట్, బర్న్-త్రూ లేదా వంకర వంటి లక్షణాలు ఏవి?",
        question_hi="क्या लक्षण दिखे (पोरोसिटी, स्लैग, अंडरकट, बर्न-थ्रू, दरार या मुड़ना)?",
        clarification_en="Specify weld bead defects or structural heat distortion.",
    ),
    KnowledgeFieldSpec(
        key="diagnostic_observations",
        label="Inspection & Fit-Up Findings",
        required=False,
        question_en="What did edge beveling, root gap, rust/oil/zinc coating, or amperage inspection show?",
        question_te="జాయింట్ అంచులు, గ్యాప్, తుప్పు/జింక్ కోటింగ్ లేదా ఆంప్స్ తనిఖీలో ఏమి కనిపించింది?",
        question_hi="बेवल, रूट गैप, जंग/तेल/जिंक कोटिंग या करंट जांच में क्या देखा गया?",
    ),
    KnowledgeFieldSpec(
        key="possible_causes",
        label="Possible Causes (Suspected)",
        required=False,
        question_en="What possible causes are suspected (damp electrodes, mill scale/oil, wrong travel speed, excessive current)?",
        question_te="తడి ఎలక్ట్రోడ్, నూనె/తుప్పు లేదా ఎక్కువ కరెంట్ వంటి సంభావ్య కారణాలు ఏమిటి?",
        question_hi="नमी वाले इलेक्ट्रोड, तेल/जंग या गलत करंट जैसे संभावित कारण क्या लगते हैं?",
    ),
    KnowledgeFieldSpec(
        key="confirmed_findings",
        label="Confirmed Findings",
        required=False,
        question_en="What defect root cause or crack extent was confirmed after grinding and dye/visual check?",
        question_te="గ్రైండింగ్ మరియు తనిఖీ తర్వాత ఖచ్చితంగా నిర్ధారించిన లోపం ఏమిటి?",
        question_hi="ग्राइंडिंग और जांच के बाद कौन सी खराबी पक्की कन्फर्म हुई?",
    ),
    KnowledgeFieldSpec(
        key="tools_and_equipment",
        label="Fabrication Tools & Safety Gear",
        required=True,
        question_en="Which grinder, chipping hammer, wire brush, welding clamps/jigs, fire blanket, and measuring tools are required?",
        question_te="యాంగిల్ గ్రైండర్, చిప్పింగ్ హామర్, వైర్ బ్రష్, క్లాంప్‌లు, ఫైర్ బ్లాంకెట్ ఏమి అవసరం?",
        question_hi="एंगल ग्राइंडर, चिपिंग हैमर, वायर ब्रश, क्लैंप, फायर ब्लैंकेट जैसे कौन से औजार चाहिए?",
        clarification_en="List preparation, clamping, deslagging, and fire safety gear.",
    ),
    KnowledgeFieldSpec(
        key="work_steps",
        label="Preparation & Welding Procedure",
        required=True,
        question_en="Walk step-by-step through edge cleaning, tack sequence, distortion control, weld passes, and inter-pass deslagging.",
        question_te="అంచుల శుభ్రత, ట్యాక్ వెల్డ్, వంకర రాకుండా క్రమం మరియు పూర్తి వెల్డింగ్ దశలను చెప్పండి.",
        question_hi="किनारे की सफाई, टैक वेल्ड, विरूपण नियंत्रण और वेल्ड पास के चरण बताएं।",
        clarification_en="Detail fit-up cleaning, tacking, pass progression, and deslagging.",
    ),
    KnowledgeFieldSpec(
        key="finishing_quality_checks",
        label="Finishing & Quality Checks",
        required=True,
        question_en="What slag cleaning, flush grinding limits, visual/penetrant crack checks, squareness verification, and anti-rust primer apply?",
        question_te="స్లాగ్ శుభ్రం చేయడం, క్రాక్/లెవెల్ తనిఖీ మరియు రస్ట్ ప్రైమర్ వేయడం ఎలా చేస్తారు?",
        question_hi="स्लैग सफाई, ग्राइंडिंग, दरार/चौकोरपन जांच और एंटी-रस्ट प्राइमर की प्रक्रिया क्या है?",
        clarification_en="Specify post-weld cleaning, non-destructive/visual inspection, and corrosion finish.",
    ),
    KnowledgeFieldSpec(
        key="safety_precautions",
        label="PPE, Fire, Fumes & Gas Cylinder Safety",
        required=True,
        question_en="What arc-flash PPE (shade helmet, leather apron/gloves), fume extraction, 10m fire clearance, and chained upright cylinder/vessel precautions are mandatory?",
        question_te="వెల్డింగ్ హెల్మెట్, లెదర్ గ్లౌజ్, పొగ వెంటిలేషన్, మంటల నివారణ మరియు గ్యాస్ సిలిండర్ భద్రతా నియమాలు ఏమిటి?",
        question_hi="आर्क-फ्लैश हेलमेट, चमड़े के दस्ताने/एप्रन, धुआं वेंटिलेशन, अग्नि सुरक्षा और गैस सिलेंडर सुरक्षा नियम क्या हैं?",
        clarification_en="Cover arc flash, burns/spatter PPE, fire/explosion watch, galvanized/stainless fume ventilation, and gas cylinder safety.",
    ),
)


TRADE_CHECKLIST_KEYS: Dict[str, Tuple[str, ...]] = {
    "motorcycle-mechanics": (
        "problem_accurate",
        "vehicle_info_correct",
        "observations_recorded",
        "causes_separated",
        "procedure_reviewed",
        "safety_present",
        "verification_documented",
    ),
    "electrical-work": (
        "equipment_circuit_reviewed",
        "observations_accurate",
        "causes_separated",
        "no_live_circuit_instructions",
        "safety_warnings_correct",
        "qualified_electrician_review",
        "verification_documented",
    ),
    "carpentry": (
        "work_wood_dimensions_reviewed",
        "joint_construction_checked",
        "observations_recorded",
        "causes_separated",
        "procedure_finishing_reviewed",
        "power_tool_dust_ppe_present",
        "verification_documented",
    ),
    "plumbing": (
        "system_pipe_reviewed",
        "observations_recorded",
        "causes_separated",
        "repair_procedure_reviewed",
        "hot_water_chemical_electrical_safety_present",
        "pressure_leak_testing_documented",
        "verification_documented",
    ),
    "welding": (
        "material_thickness_position_reviewed",
        "process_filler_reviewed",
        "observations_recorded",
        "causes_separated",
        "arc_fire_fume_cylinder_safety_present",
        "procedure_finishing_reviewed",
        "verification_documented",
    ),
}

PRIMARY_EQUIP_KEY_BY_TRADE: Dict[str, str] = {
    "motorcycle-mechanics": "vehicle_make_model",
    "electrical-work": "electrical_system",
    "carpentry": "wood_material",
    "plumbing": "pipe_material_diameter",
    "welding": "base_material_thickness",
}

TRADE_CRITICAL_HAZARDS: Dict[str, Tuple[Tuple[str, str], ...]] = {
    "carpentry": (
        ("kickback", "saw kickback hazard"),
        ("unguarded", "unguarded power saw/cutter"),
        ("blade guard missing", "missing blade guard"),
        ("missing guard", "missing tool guard"),
        ("broken blade", "damaged cutting blade"),
        ("cracked blade", "damaged cutting blade"),
        ("fine sawdust", "wood dust inhalation risk"),
        ("mdf dust", "MDF formaldehyde/fine dust inhalation"),
        ("dust cloud", "heavy wood dust hazard"),
        ("concealed wire", "hidden electrical cable in wall/frame"),
        ("live wire", "hidden electrical hazard"),
    ),
    "plumbing": (
        ("boiling water", "hot water scald hazard"),
        ("scald", "hot water scald hazard"),
        ("hot geyser", "pressurized hot water hazard"),
        ("steam", "pressurized steam/hot line hazard"),
        ("sewer gas", "toxic sewer gas / confined space hazard"),
        ("manhole", "confined space manhole hazard"),
        ("septic tank", "confined space toxic gas hazard"),
        ("confined space", "confined space entry hazard"),
        ("h2s", "hydrogen sulfide gas risk"),
        ("hydrochloric", "corrosive drain acid chemical burn risk"),
        ("muriatic", "corrosive drain acid chemical burn risk"),
        ("caustic", "caustic chemical burn hazard"),
        ("acid drain", "acid splash & fume hazard"),
        ("geyser live", "water + live electricity shock hazard"),
        ("submersible wire", "water + electrical pump wiring hazard"),
        ("wet switch", "water + electrical hazard"),
    ),
    "welding": (
        ("arc flash", "UV arc flash eye/skin burn risk"),
        ("arc eye", "UV arc flash eye injury"),
        ("galvanized", "toxic zinc fume exposure (metal fume fever risk)"),
        ("zinc fume", "toxic zinc fume inhalation"),
        ("fume", "welding fume inhalation risk"),
        ("fuel tank", "explosive vapor / fuel vessel welding risk"),
        ("petrol drum", "explosive drum welding risk"),
        ("diesel tank", "explosive tank welding risk"),
        ("chemical drum", "closed drum explosion hazard"),
        ("acetylene leak", "flammable gas leak & flashback hazard"),
        ("gas leak", "flammable gas cylinder leak"),
        ("flashback", "oxy-fuel flashback hazard"),
        ("sparks near", "fire ignition risk near flammables"),
        ("no helmet", "missing arc welding eye/face protection"),
    ),
}

STANDARD_TRADE_SAFETY_POLICY: Dict[str, str] = {
    "carpentry": (
        "Carpentry Safety Policy: Keep saw and router guards installed, clamp stock firmly before cutting or drilling, "
        "use push sticks on table saws, wear safety goggles, hearing protection, and an N95/dust respirator for wood or MDF dust."
    ),
    "plumbing": (
        "Plumbing Safety Policy: Shut off main valves and depressurize/cool hot-water geyser lines before opening joints, "
        "wear gloves/eye protection with solvent cement or descalers, verify ventilation/gas safety before confined-space drains, "
        "and isolate electrical pump or water-heater breakers near wet work."
    ),
    "welding": (
        "Welding & Fabrication Safety Policy: Wear an auto-darkening helmet (shade 10-12), leather gauntlets, apron, and safety boots; "
        "shield bystanders from arc flash, clear flammables within 10m with a CO2/ABC extinguisher nearby, extract fumes (especially galvanized/stainless), "
        "chain gas cylinders upright with valve caps, and NEVER weld sealed fuel/chemical drums."
    ),
}

_TRADE_HAZARD_CRITICAL_PREFIX: Dict[str, str] = {
    "carpentry": (
        "CRITICAL CARPENTRY HAZARD ALERT ({hazards}): Stop power tool operation immediately. Verify guards are locked in place, "
        "disconnect power before clearing jams or changing blades, clamp material securely, wear eye/dust PPE, and consult a senior carpenter."
    ),
    "plumbing": (
        "CRITICAL PLUMBING HAZARD ALERT ({hazards}): Do NOT open pressurized hot lines, handle corrosive drain chemicals, or enter confined "
        "manholes/pits without gas testing and backup. Isolate electrical geyser/pump breakers before touching wet fittings and consult a senior plumber."
    ),
    "welding": (
        "CRITICAL WELDING & FIRE/EXPLOSION HAZARD ALERT ({hazards}): Stop welding/cutting immediately. NEVER strike an arc near fuel tanks, "
        "sealed drums, leaking gas hoses, or unventilated galvanized coatings without proper fume extraction, PPE, and certified supervision."
    ),
}

_TRADE_METADATA_KEYS: Dict[str, Tuple[str, ...]] = {
    "carpentry": (
        "work_type",
        "wood_material",
        "dimensions_measurements",
        "joint_construction",
        "finishing_treatment",
    ),
    "plumbing": (
        "plumbing_system_location",
        "pipe_material_diameter",
        "supply_drainage_type",
        "fittings_components",
        "preventive_maintenance",
    ),
    "welding": (
        "fabrication_task",
        "base_material_thickness",
        "joint_position",
        "welding_process_equipment",
        "electrode_filler",
        "finishing_quality_checks",
    ),
}

TRADE_FIELD_LABELS: Dict[str, str] = {
    "work_type": "Type of Carpentry Work",
    "wood_material": "Material & Wood Type",
    "dimensions_measurements": "Dimensions & Measurements",
    "joint_construction": "Joint Type & Construction Method",
    "finishing_treatment": "Finishing, Sealing & Surface Treatment",
    "plumbing_system_location": "Plumbing System & Location",
    "pipe_material_diameter": "Pipe Material & Diameter",
    "supply_drainage_type": "Supply / Drainage Type",
    "fittings_components": "Fittings & Components",
    "preventive_maintenance": "Preventive Maintenance",
    "fabrication_task": "Fabrication or Repair Task",
    "base_material_thickness": "Base Material & Thickness",
    "joint_position": "Joint Type & Welding Position",
    "welding_process_equipment": "Welding Process & Equipment",
    "electrode_filler": "Electrode or Filler Material",
    "finishing_quality_checks": "Finishing & Quality Checks",
}


def evaluate_non_electrical_trade_safety(trade_slug: str, texts: List[str]) -> Dict[str, Any]:
    """Evaluate trade-specific safety rules for Carpentry, Plumbing, and Welding."""
    if trade_slug not in ("carpentry", "plumbing", "welding"):
        return {
            "level": "none",
            "hazards_detected": [],
            "warning_message": "",
            "energized_work_prohibited": False,
        }

    combined = " ".join(texts).lower()
    detected: List[str] = []
    for needle, label in TRADE_CRITICAL_HAZARDS.get(trade_slug, ()):
        if needle in combined and label not in detected:
            detected.append(label)

    # Also detect secondary electrical risk during plumbing or carpentry
    if trade_slug in ("carpentry", "plumbing") and any(
        w in combined for w in ("electric shock", "exposed wire", "live wire", "spark")
    ):
        if "nearby electrical shock/wire risk" not in detected:
            detected.append("nearby electrical shock/wire risk")

    if detected:
        prefix = _TRADE_HAZARD_CRITICAL_PREFIX[trade_slug].format(hazards=", ".join(detected))
        return {
            "level": "critical",
            "hazards_detected": detected,
            "warning_message": f"{prefix} {STANDARD_TRADE_SAFETY_POLICY[trade_slug]}",
            "energized_work_prohibited": False,
        }

    return {
        "level": "standard",
        "hazards_detected": [],
        "warning_message": STANDARD_TRADE_SAFETY_POLICY[trade_slug],
        "energized_work_prohibited": False,
    }


def extract_trade_metadata_from_known(
    trade_slug: str,
    known: Dict[str, Any],
) -> Dict[str, Any]:
    """Extract preserved trade-specific structured metadata dict from adaptive known_facts."""
    keys = _TRADE_METADATA_KEYS.get(trade_slug, ())
    out: Dict[str, Any] = {}
    for k in keys:
        val = known.get(k)
        if isinstance(val, list):
            cleaned = [str(x).strip() for x in val if str(x).strip()]
            if cleaned:
                out[k] = "; ".join(cleaned)
        elif val is not None and str(val).strip():
            out[k] = str(val).strip()
    return out


_WOOD_MATERIALS = (
    "teak",
    "sal wood",
    "sal",
    "pine",
    "sheesham",
    "rosewood",
    "oak",
    "marine plywood",
    "marine ply",
    "commercial plywood",
    "plywood",
    "blockboard",
    "mdf",
    "hdf",
    "particle board",
    "veneer",
    "laminate",
    "hardwood",
    "softwood",
    "timber",
)

_CARPENTRY_JOINTS = (
    "mortise and tenon",
    "mortise",
    "tenon",
    "dovetail",
    "butt joint",
    "rabbet",
    "rebate",
    "dado",
    "tongue and groove",
    "dowel joint",
    "dowel",
    "biscuit",
    "miter",
    "mitre",
    "concealed hinge",
    "auto hinge",
    "lap joint",
    "box joint",
)

_CARPENTRY_WORK_TYPES = (
    "door frame",
    "window frame",
    "door shutter",
    "window shutter",
    "cabinet",
    "wardrobe",
    "cupboard",
    "kitchen cabinet",
    "drawer",
    "shelf",
    "shelving",
    "partition",
    "bed frame",
    "table",
    "chair",
    "roof truss",
    "staircase",
    "flooring",
)

_CARPENTRY_SYMPTOMS = (
    "swollen",
    "swelling",
    "binding",
    "rubbing",
    "sticking",
    "warped",
    "warping",
    "bowed",
    "sagging",
    "loose hinge",
    "stripped screw",
    "crack",
    "split",
    "gap",
    "misaligned",
    "squeaking",
    "wobble",
    "termite",
    "borer",
    "delamination",
)

_PIPE_MATERIALS = (
    "cpvc",
    "upvc",
    "pvc",
    "ppr",
    "hdpe",
    "gi pipe",
    "gi",
    "galvanized iron",
    "cast iron",
    "ci pipe",
    "copper pipe",
    "copper",
    "composite",
    "swr",
)

_PLUMBING_LOCATIONS = (
    "bathroom",
    "kitchen sink",
    "kitchen",
    "overhead tank",
    "terrace tank",
    "sump",
    "toilet",
    "wc",
    "washbasin",
    "utility",
    "balcony",
    "shaft",
    "riser",
    "inspection chamber",
    "manhole",
    "concealed wall",
)

_PLUMBING_FITTINGS = (
    "ball valve",
    "gate valve",
    "angle cock",
    "bib cock",
    "stop cock",
    "flush valve",
    "brass elbow",
    "elbow",
    "tee",
    "union",
    "fta",
    "mta",
    "coupler",
    "reducer",
    "flange",
    "p-trap",
    "nahani trap",
    "floor trap",
    "bottle trap",
    "gasket",
    "washer",
    "non-return valve",
    "nrv",
    "float valve",
)

_PLUMBING_SYMPTOMS = (
    "leaking",
    "leakage",
    "leak",
    "dripping",
    "drip",
    "seepage",
    "seep",
    "dampness",
    "damp wall",
    "blocked",
    "blockage",
    "clogged",
    "choked",
    "slow drain",
    "backflow",
    "overflow",
    "low pressure",
    "pressure drop",
    "air lock",
    "water hammer",
    "foul smell",
    "gurgling",
)

_WELDING_METALS = (
    "mild steel",
    "ms plate",
    "ms tube",
    "ms pipe",
    "ms angle",
    "stainless steel",
    "ss 304",
    "ss 316",
    "galvanized steel",
    "gi sheet",
    "gi pipe",
    "cast iron",
    "aluminum",
    "aluminium",
    "carbon steel",
    "structural steel",
)

_WELDING_PROCESSES = (
    "smaw",
    "stick welding",
    "arc welding",
    "mig",
    "gmaw",
    "mag",
    "tig",
    "gtaw",
    "fcaw",
    "flux core",
    "oxy-acetylene",
    "oxy acetylene",
    "gas welding",
    "brazing",
)

_WELDING_POSITIONS = (
    "butt joint",
    "lap joint",
    "fillet",
    "t-joint",
    "tee joint",
    "corner joint",
    "edge joint",
    "flat position",
    "horizontal position",
    "vertical position",
    "overhead position",
    "1g",
    "2g",
    "3g",
    "4g",
    "1f",
    "2f",
    "3f",
    "4f",
)

_WELDING_ELECTRODES = (
    "e6013",
    "e6011",
    "e6010",
    "e7018",
    "er70s-6",
    "er308l",
    "er316l",
    "e308",
    "ni-rod",
    "tungsten",
    "argon",
    "co2",
)

_WELDING_SYMPTOMS = (
    "porosity",
    "pinhole",
    "slag inclusion",
    "undercut",
    "burn-through",
    "burn through",
    "cold lap",
    "lack of fusion",
    "incomplete penetration",
    "spatter",
    "distortion",
    "warping",
    "cracking",
    "crack",
    "weld failure",
    "arc blow",
)

_DIM_RE = re.compile(
    r"\b\d+(?:\.\d+)?\s*(?:mm|cm|inch|inches|in|ft|feet|gauge|swg|\"|')\b",
    re.IGNORECASE,
)


def extract_new_trade_facts(
    trade_slug: str,
    cleaned: str,
    lower: str,
    is_initial: bool,
    target_field: str,
    is_hypothesis: bool,
    add_fact_fn: Any,
    known: Dict[str, Any],
    confidence: Dict[str, float],
    confirmed_markers: Tuple[str, ...],
) -> None:
    """Populate domain facts cleanly for Carpentry, Plumbing, and Welding & Fabrication."""
    if is_initial and "problem_description" not in known:
        add_fact_fn(known, confidence, "problem_description", cleaned, 0.88)

    if trade_slug == "carpentry":
        woods = [w for w in _WOOD_MATERIALS if w in lower]
        if woods and "wood_material" not in known:
            add_fact_fn(known, confidence, "wood_material", ", ".join(dict.fromkeys(woods)), 0.88)

        wtypes = [t for t in _CARPENTRY_WORK_TYPES if t in lower]
        if wtypes and "work_type" not in known:
            add_fact_fn(known, confidence, "work_type", ", ".join(dict.fromkeys(wtypes)), 0.85)

        joints = [j for j in _CARPENTRY_JOINTS if j in lower]
        if joints and "joint_construction" not in known:
            add_fact_fn(known, confidence, "joint_construction", ", ".join(dict.fromkeys(joints)), 0.85)

        dims = [m.group(0).strip() for m in _DIM_RE.finditer(cleaned)]
        if dims and "dimensions_measurements" not in known:
            add_fact_fn(known, confidence, "dimensions_measurements", ", ".join(dict.fromkeys(dims)), 0.85)

        syms = [s for s in _CARPENTRY_SYMPTOMS if s in lower]
        if syms:
            add_fact_fn(known, confidence, "symptoms", syms, 0.88)

    elif trade_slug == "plumbing":
        pipes = [p for p in _PIPE_MATERIALS if p in lower]
        dims = [m.group(0).strip() for m in _DIM_RE.finditer(cleaned)]
        if (pipes or dims) and "pipe_material_diameter" not in known:
            combined = " ".join(dict.fromkeys(pipes + dims)).strip()
            add_fact_fn(known, confidence, "pipe_material_diameter", combined, 0.88)

        locs = [loc for loc in _PLUMBING_LOCATIONS if loc in lower]
        if locs and "plumbing_system_location" not in known:
            add_fact_fn(known, confidence, "plumbing_system_location", ", ".join(dict.fromkeys(locs)), 0.86)

        if any(kw in lower for kw in ("hot water", "geyser", "solar heater")):
            add_fact_fn(known, confidence, "supply_drainage_type", "Hot water supply line", 0.84)
        elif any(kw in lower for kw in ("drain", "drainage", "greywater", "soil", "waste line", "trap", "sewer")):
            add_fact_fn(known, confidence, "supply_drainage_type", "Gravity / waste drainage line", 0.84)
        elif any(kw in lower for kw in ("cold water", "supply line", "pump line", "overhead tank", "riser")):
            add_fact_fn(known, confidence, "supply_drainage_type", "Pressurized / potable water supply line", 0.84)

        fittings = [f for f in _PLUMBING_FITTINGS if f in lower]
        if fittings:
            add_fact_fn(known, confidence, "fittings_components", ", ".join(dict.fromkeys(fittings)), 0.85)

        syms = [s for s in _PLUMBING_SYMPTOMS if s in lower]
        if syms:
            add_fact_fn(known, confidence, "symptoms", syms, 0.88)

    elif trade_slug == "welding":
        metals = [m for m in _WELDING_METALS if m in lower]
        dims = [m.group(0).strip() for m in _DIM_RE.finditer(cleaned)]
        if (metals or dims) and "base_material_thickness" not in known:
            combined = " ".join(dict.fromkeys(metals + dims)).strip()
            add_fact_fn(known, confidence, "base_material_thickness", combined, 0.88)

        procs = [p for p in _WELDING_PROCESSES if p in lower]
        if procs and "welding_process_equipment" not in known:
            add_fact_fn(known, confidence, "welding_process_equipment", ", ".join(dict.fromkeys(procs)), 0.86)

        jpos = [jp for jp in _WELDING_POSITIONS if jp in lower]
        if jpos and "joint_position" not in known:
            add_fact_fn(known, confidence, "joint_position", ", ".join(dict.fromkeys(jpos)), 0.85)

        elecs = [el for el in _WELDING_ELECTRODES if el in lower]
        if elecs and "electrode_filler" not in known:
            add_fact_fn(known, confidence, "electrode_filler", ", ".join(dict.fromkeys(elecs)), 0.85)

        syms = [s for s in _WELDING_SYMPTOMS if s in lower]
        if syms:
            add_fact_fn(known, confidence, "symptoms", syms, 0.88)

    if is_hypothesis:
        add_fact_fn(known, confidence, "possible_causes", [cleaned], 0.6)
    elif (
        target_field not in ("diagnostic_observations", "possible_causes")
        and any(m in lower for m in confirmed_markers)
    ):
        add_fact_fn(known, confidence, "confirmed_findings", [cleaned], 0.85)
