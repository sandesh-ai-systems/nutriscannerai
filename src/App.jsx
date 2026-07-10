import React, { useState, useEffect, useRef } from 'react';
import { 
  Camera, 
  Upload, 
  Check, 
  Trash2, 
  Eye, 
  EyeOff, 
  Lock, 
  Sparkles, 
  Activity, 
  ShieldAlert, 
  AlertCircle, 
  PlusCircle, 
  MinusCircle, 
  RefreshCw, 
  X, 
  ArrowRight,
  Info
} from 'lucide-react';
import { GoogleGenerativeAI } from '@google/generative-ai';
import './App.css';

// Pre-defined diet goals
const GOALS = [
  { id: 'balanced', label: 'Balanced Diet', desc: 'Optimal ratio of macros for general health.' },
  { id: 'weight_loss', label: 'Weight Loss', desc: 'Calorie control and high fiber for satiety.' },
  { id: 'muscle_gain', label: 'Muscle Gain', desc: 'High protein focus to support muscle recovery.' },
  { id: 'low_carb', label: 'Keto / Low Carb', desc: 'Very low carbs, moderate protein, high healthy fats.' },
  { id: 'diabetic', label: 'Diabetic-Friendly', desc: 'Very low sugar, low glycemic index foods.' },
  { id: 'low_sodium', label: 'Heart Healthy', desc: 'Strict limit on sodium and saturated fats.' }
];

// Sample images for testing (Unsplash)
const SAMPLE_FOODS = [
  {
    id: 'avocado_toast',
    name: 'Avocado Toast & Egg',
    url: 'https://images.unsplash.com/photo-1541532713592-79a0317b6b77?w=300&auto=format&fit=crop&q=80',
    type: 'image/jpeg'
  },
  {
    id: 'cheeseburger',
    name: 'Bacon Cheeseburger',
    url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&auto=format&fit=crop&q=80',
    type: 'image/jpeg'
  },
  {
    id: 'quinoa_bowl',
    name: 'Quinoa Buddha Bowl',
    url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300&auto=format&fit=crop&q=80',
    type: 'image/jpeg'
  },
  {
    id: 'pepperoni_pizza',
    name: 'Pepperoni Pizza',
    url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=300&auto=format&fit=crop&q=80',
    type: 'image/jpeg'
  }
];

function App() {
  // --- States ---
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isApiSaved, setIsApiSaved] = useState(false);
  
  const [selectedGoal, setSelectedGoal] = useState('balanced');
  const [captureMode, setCaptureMode] = useState('upload'); // 'upload' | 'camera'
  const [selectedImage, setSelectedImage] = useState(null); // Base64 data URL
  const [imageType, setImageType] = useState('image/jpeg');
  const [isSampleImage, setIsSampleImage] = useState(false);
  const [activeSampleId, setActiveSampleId] = useState(null);
  
  // Camera specific states
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  
  // AI analysis states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [nutritionData, setNutritionData] = useState(null);
  const [activeTab, setActiveTab] = useState('exclude'); // 'exclude' | 'include' | 'substitute'
  const [demoModeActive, setDemoModeActive] = useState(false);
  
  // Scan history state
  const [scanHistory, setScanHistory] = useState([]);

  // --- Refs ---
  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const streamRef = useRef(null);

  // --- Initial Load ---
  useEffect(() => {
    // Load API Key
    const savedKey = localStorage.getItem('gemini_api_key');
    if (savedKey) {
      setApiKey(savedKey);
      setIsApiSaved(true);
    }
    
    // Load Goal
    const savedGoal = localStorage.getItem('user_diet_goal');
    if (savedGoal) {
      setSelectedGoal(savedGoal);
    }
    
    // Load History
    const savedHistory = localStorage.getItem('scan_history');
    if (savedHistory) {
      try {
        setScanHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error('Failed to parse history', e);
      }
    }
  }, []);

  // Clean up camera on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Re-calculate / adjust nutrition analysis if goal changes and we are displaying a sample/mock response
  useEffect(() => {
    if (nutritionData && (isSampleImage || demoModeActive)) {
      // Re-trigger the mock data load to reflect the new goal adjustments
      const sampleId = activeSampleId || getSampleIdByName(nutritionData.foodName);
      if (sampleId) {
        loadMockData(sampleId, selectedGoal);
      }
    }
  }, [selectedGoal]);

  // Helper to find sample ID by food name
  const getSampleIdByName = (name) => {
    if (name.includes('Avocado')) return 'avocado_toast';
    if (name.includes('Burger') || name.includes('Cheeseburger')) return 'cheeseburger';
    if (name.includes('Quinoa') || name.includes('Bowl') || name.includes('Buddha')) return 'quinoa_bowl';
    if (name.includes('Pizza')) return 'pepperoni_pizza';
    return null;
  };

  // --- API Key management ---
  const handleSaveApiKey = (e) => {
    e.preventDefault();
    if (apiKey.trim()) {
      localStorage.setItem('gemini_api_key', apiKey.trim());
      setIsApiSaved(true);
      setError(null);
    }
  };

  const handleClearApiKey = () => {
    localStorage.removeItem('gemini_api_key');
    setApiKey('');
    setIsApiSaved(false);
  };

  // --- Goal change ---
  const handleGoalChange = (goalId) => {
    setSelectedGoal(goalId);
    localStorage.setItem('user_diet_goal', goalId);
  };

  // --- Camera Operations ---
  const startCamera = async () => {
    setCameraError(null);
    setCaptureMode('camera');
    setSelectedImage(null);
    setIsSampleImage(false);
    setActiveSampleId(null);
    
    try {
      const constraints = {
        video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } }
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      console.error('Camera access error:', err);
      setCameraError('Unable to access camera. Please check permissions or upload an image instead.');
      setCaptureMode('upload');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    const ctx = canvas.getContext('2d');
    // Mirror if front camera (optional, usually not needed for food photos)
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    const base64Data = canvas.toDataURL('image/jpeg');
    setSelectedImage(base64Data);
    setImageType('image/jpeg');
    setIsSampleImage(false);
    setActiveSampleId(null);
    stopCamera();
  };

  // --- Image Upload handlers ---
  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      processImageFile(file);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      processImageFile(file);
    }
  };

  const processImageFile = (file) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      setSelectedImage(event.target.result);
      setImageType(file.type);
      setIsSampleImage(false);
      setActiveSampleId(null);
      stopCamera();
    };
    reader.readAsDataURL(file);
  };

  const removeSelectedImage = () => {
    setSelectedImage(null);
    setIsSampleImage(false);
    setActiveSampleId(null);
    setError(null);
  };

  // --- History Management ---
  const saveToHistory = (data, imageSrc, goalUsed) => {
    const newHistoryItem = {
      id: Date.now(),
      foodName: data.foodName,
      calories: data.calories,
      healthScore: data.healthScore,
      verdict: data.verdict,
      image: imageSrc,
      goal: goalUsed || selectedGoal,
      timestamp: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    };

    setScanHistory(prev => {
      const updated = [newHistoryItem, ...prev.filter(item => item.foodName !== data.foodName)].slice(0, 10);
      localStorage.setItem('scan_history', JSON.stringify(updated));
      return updated;
    });
  };

  const clearHistory = () => {
    localStorage.removeItem('scan_history');
    setScanHistory([]);
  };

  const loadHistoryItem = (item) => {
    setSelectedImage(item.image);
    // Determine if it was a sample or custom scan
    const sample = SAMPLE_FOODS.find(s => s.url === item.image);
    if (sample) {
      setIsSampleImage(true);
      setActiveSampleId(sample.id);
    } else {
      setIsSampleImage(false);
      setActiveSampleId(null);
    }
    
    // Set goal to match what item was scanned with
    if (item.goal) {
      setSelectedGoal(item.goal);
    }

    // Since we save full scans or can rebuild them, let's load or rebuild
    // To make it instant, we load a cached mock or re-analyze.
    // If it is custom, we'll need to re-run or fetch from localstorage.
    // Let's store full analysis in history to avoid re-calls!
    // Let's enhance history logic to store full analysis if available.
    // Let's check if the history item has full details.
    if (item.fullDetails) {
      setNutritionData(item.fullDetails);
      setDemoModeActive(false);
    } else {
      // Re-trigger analysis or load mock
      if (sample) {
        loadMockData(sample.id, item.goal || selectedGoal);
      } else {
        // For custom history item, we reconstruct basic details or re-trigger if API key is active
        if (apiKey) {
          analyzeFoodImage(item.image, 'image/jpeg', item.goal || selectedGoal);
        } else {
          setError("API Key required to re-analyze custom history item.");
        }
      }
    }
  };

  // --- Sample Image Loading ---
  const handleSelectSample = (sample) => {
    setSelectedImage(sample.url);
    setImageType(sample.type);
    setIsSampleImage(true);
    setActiveSampleId(sample.id);
    stopCamera();
    
    // Load mock details immediately as visual demo
    loadMockData(sample.id, selectedGoal);
  };

  // --- Mock Data Generator (Demo Mode) ---
  const loadMockData = (sampleId, goalId) => {
    setLoading(true);
    setError(null);
    setDemoModeActive(true);
    
    setTimeout(() => {
      let data = {};
      const goalLabel = GOALS.find(g => g.id === goalId)?.label || 'Balanced Diet';
      
      switch (sampleId) {
        case 'avocado_toast':
          data = {
            foodName: "Avocado Toast with Poached Egg",
            servingSize: "1 slice / 150g",
            calories: 380,
            protein: 14,
            carbs: 32,
            fats: 22,
            sugar: 3,
            fiber: 8,
            sodium: 480,
            assessment: `Avocado toast with a poached egg is an excellent source of healthy monounsaturated fats, dietary fiber, and high-quality protein. Highly recommended for a ${goalLabel}.`,
            exclusions: [
              { item: "Excess butter/cooking oil", reason: "Avocados provide high-quality fats; additional oils add empty calories.", impact: "Medium" },
              { item: "Refined white bread base", reason: "Spikes blood sugars and lacks fiber.", impact: "High" }
            ],
            inclusions: [
              { item: "Spinach or arugula greens", reason: "Adds folate, iron, and volume without extra carbs.", impact: "High" },
              { item: "Chia or pumpkin seeds", reason: "Enriches the meal with zinc, magnesium, and omega-3s.", impact: "Medium" }
            ],
            substitutions: [
              { original: "White Bread", replacement: "Whole Grain Sourdough", benefit: "Lowers glycemic load, increases fiber, and improves digestion." },
              { original: "Table Salt", replacement: "Lemon juice & chili flakes", benefit: "Cuts sodium levels while magnifying natural flavors." }
            ]
          };
          
          // Adjust based on goals
          if (goalId === 'weight_loss') {
            data.healthScore = 82;
            data.verdict = 'GOOD';
            data.assessment += " Great satiety from fiber. Watch the bread portion to stay in deficit.";
          } else if (goalId === 'muscle_gain') {
            data.healthScore = 85;
            data.verdict = 'GOOD';
            data.assessment += " Good protein base. Consider adding an extra egg white to hit higher macros.";
          } else if (goalId === 'low_carb') {
            data.healthScore = 65;
            data.verdict = 'CAUTION';
            data.assessment += " The bread carries 30g+ of carbs. Recommend switching to a keto bread or lettuce base.";
            data.exclusions.push({ item: "Traditional wheat bread", reason: "Too high in carbohydrates for ketosis.", impact: "High" });
            data.substitutions[0] = { original: "Wheat Bread", replacement: "Almond Flour Keto Bread", benefit: "Drops net carbs to less than 4g, keeping you in ketosis." };
          } else if (goalId === 'diabetic') {
            data.healthScore = 80;
            data.verdict = 'GOOD';
            data.assessment += " Healthy fats and fiber slow down glucose absorption, helping prevent spikes.";
          } else if (goalId === 'low_sodium') {
            data.healthScore = 75;
            data.verdict = 'CAUTION';
            data.assessment += " Bread and salt toppings contain moderate sodium. Limit added salt.";
            data.exclusions.push({ item: "Flaky sea salt toppings", reason: "Quickly elevates sodium concentration.", impact: "High" });
          } else {
            data.healthScore = 90;
            data.verdict = 'GOOD';
          }
          break;

        case 'cheeseburger':
          data = {
            foodName: "Double Bacon Cheeseburger",
            servingSize: "1 burger / 320g",
            calories: 850,
            protein: 48,
            carbs: 45,
            fats: 54,
            sugar: 9,
            fiber: 2,
            sodium: 1450,
            assessment: `This double bacon cheeseburger is extremely dense in saturated fats and sodium. While high in protein, it is generally not optimal for a ${goalLabel}.`,
            exclusions: [
              { item: "Processed Bacon strips", reason: "Contains nitrates and extreme sodium content.", impact: "High" },
              { item: "Mayonnaise & heavy burger sauce", reason: "Adds substantial empty fat calories (approx. 120 kcal).", impact: "High" },
              { item: "Double patty portion", reason: "A single patty provides sufficient protein with half the saturated fat.", impact: "Medium" }
            ],
            inclusions: [
              { item: "Fresh tomatoes, lettuce, red onions", reason: "Supplies critical potassium and antioxidants.", impact: "High" }
            ],
            substitutions: [
              { original: "Brioche Bun", replacement: "Lettuce wrap or Whole wheat bun", benefit: "Significantly lowers glycemic index and calories." },
              { original: "Bacon / Cheddar", replacement: "Sliced avocado or tomato relish", benefit: "Swaps harmful trans-fats for monounsaturated fats and fiber." }
            ]
          };

          // Adjust based on goals
          if (goalId === 'weight_loss') {
            data.healthScore = 20;
            data.verdict = 'AVOID';
            data.assessment += " Extremely high calorie density makes maintaining a calorie deficit difficult.";
          } else if (goalId === 'muscle_gain') {
            data.healthScore = 55;
            data.verdict = 'CAUTION';
            data.assessment += " Provides 48g of protein which supports muscle growth, but the saturated fat (54g) is dangerously high.";
          } else if (goalId === 'low_carb') {
            data.healthScore = 60;
            data.verdict = 'CAUTION';
            data.assessment += " High in fats and proteins which fit keto, but the bun adds 45g of simple carbs. Switch to a lettuce wrap.";
            data.substitutions[0] = { original: "Brioche Bun", replacement: "Lettuce Wrap", benefit: "Reduces carbohydrates to near 0g, making this meal keto-compliant." };
          } else if (goalId === 'diabetic') {
            data.healthScore = 25;
            data.verdict = 'AVOID';
            data.assessment += " Refined brioche bun and ketchup trigger rapid insulin and blood sugar spikes.";
          } else if (goalId === 'low_sodium') {
            data.healthScore = 15;
            data.verdict = 'AVOID';
            data.assessment += " With 1450mg of sodium, this single meal exceeds 70% of the daily heart-healthy limit.";
          } else {
            data.healthScore = 32;
            data.verdict = 'AVOID';
          }
          break;

        case 'quinoa_bowl':
          data = {
            foodName: "Quinoa Buddha Bowl with Roasted Chickpeas",
            servingSize: "1 bowl / 380g",
            calories: 420,
            protein: 15,
            carbs: 58,
            fats: 16,
            sugar: 5,
            fiber: 12,
            sodium: 350,
            assessment: `Highly nutritious plant-based meal. Quinoa provides complete protein, while sweet potatoes offer vitamin A. Perfect match for a ${goalLabel}.`,
            exclusions: [
              { item: "Store-bought creamy tahini dressing", reason: "Often has hidden oils and sugars that skyrocket calories.", impact: "High" },
              { item: "Excess dried fruits or sweet glazes", reason: "Can add heavy simple sugar content.", impact: "Low" }
            ],
            inclusions: [
              { item: "Fresh lemon squeeze & olive oil", reason: "Aids absorption of fat-soluble vitamins (A, D, E, K).", impact: "High" },
              { item: "Hemp seeds or sliced almonds", reason: "Adds essential healthy omega-3 fatty acids.", impact: "Medium" }
            ],
            substitutions: [
              { original: "Creamy dressing", replacement: "Lemon tahini (homemade) or balsamic", benefit: "Provides heart-healthy fats without industrial seed oils." }
            ]
          };

          // Adjust based on goals
          if (goalId === 'weight_loss') {
            data.healthScore = 92;
            data.verdict = 'GOOD';
          } else if (goalId === 'muscle_gain') {
            data.healthScore = 80;
            data.verdict = 'GOOD';
            data.assessment += " High in nutrients, but protein (15g) could be boosted. Suggest adding grilled chicken, tofu, or tempeh.";
            data.inclusions.unshift({ item: "Grilled chicken breast / Tofu", reason: "Boosts protein content by 25g+ for muscle synthesis.", impact: "High" });
          } else if (goalId === 'low_carb') {
            data.healthScore = 35;
            data.verdict = 'AVOID';
            data.assessment += " Quinoa, chickpeas, and sweet potatoes are high in carbohydrates (58g), which will disrupt ketosis.";
            data.exclusions.push({ item: "Quinoa and Sweet Potato base", reason: "Carbohydrate-dense items that prevent ketosis.", impact: "High" });
            data.substitutions.push({ original: "Quinoa & sweet potato", replacement: "Cauliflower rice & spinach base", benefit: "Cuts net carbs from 46g to under 6g." });
          } else if (goalId === 'diabetic') {
            data.healthScore = 88;
            data.verdict = 'GOOD';
            data.assessment += " High fiber (12g) acts as a buffer, preventing sudden glucose spikes. Great low glycemic index choice.";
          } else if (goalId === 'low_sodium') {
            data.healthScore = 95;
            data.verdict = 'GOOD';
            data.assessment += " Naturally very low in sodium. Keep salt addition during roasting to a minimum.";
          } else {
            data.healthScore = 95;
            data.verdict = 'GOOD';
          }
          break;

        case 'pepperoni_pizza':
          data = {
            foodName: "Pepperoni Pizza (Standard Crust)",
            servingSize: "2 slices / 200g",
            calories: 580,
            protein: 22,
            carbs: 68,
            fats: 24,
            sugar: 6,
            fiber: 3,
            sodium: 1180,
            assessment: `This pepperoni pizza is rich in sodium, saturated fats, and fast-acting carbs. It should be consumed in moderation for a ${goalLabel}.`,
            exclusions: [
              { item: "Processed Pepperoni slices", reason: "Processed meat high in sodium, nitrates, and saturated fats.", impact: "High" },
              { item: "Stuffed crust or double cheese", reason: "Drastically elevates sodium and saturated fat content.", impact: "High" }
            ],
            inclusions: [
              { item: "Vegetable toppings (peppers, mushrooms)", reason: "Adds fiber, vitamins, and minerals.", impact: "High" },
              { item: "Side green salad", reason: "Eating greens first creates a fiber matrix that slows down carb absorption.", impact: "High" }
            ],
            substitutions: [
              { original: "Pepperoni", replacement: "Grilled chicken breast or sliced tomatoes", benefit: "Cuts sodium by 60% and lowers saturated fat." },
              { original: "Refined White Crust", replacement: "Thin Cauliflower Crust", benefit: "Reduces carbohydrate density and calories." }
            ]
          };

          // Adjust based on goals
          if (goalId === 'weight_loss') {
            data.healthScore = 40;
            data.verdict = 'CAUTION';
            data.assessment += " 580 calories for only 2 slices is calorie-dense. Easy to overeat.";
          } else if (goalId === 'muscle_gain') {
            data.healthScore = 55;
            data.verdict = 'CAUTION';
            data.assessment += " Contains 22g of protein, but accompanied by a high percentage of saturated fat and refined flour.";
          } else if (goalId === 'low_carb') {
            data.healthScore = 30;
            data.verdict = 'AVOID';
            data.assessment += " Regular flour crust has 68g of carbs, which is too high for a low-carb diet.";
            data.substitutions[1] = { original: "Standard Crust", replacement: "Almond Flour Crust", benefit: "Reduces carbs by 85%, making it Keto-friendly." };
          } else if (goalId === 'diabetic') {
            data.healthScore = 35;
            data.verdict = 'AVOID';
            data.assessment += " Refined white flour crust triggers rapid blood glucose elevations.";
          } else if (goalId === 'low_sodium') {
            data.healthScore = 20;
            data.verdict = 'AVOID';
            data.assessment += " Loaded with 1180mg of sodium (due to cheese, sauce, pepperoni), which strains blood pressure.";
          } else {
            data.healthScore = 45;
            data.verdict = 'CAUTION';
          }
          break;

        default:
          data = {
            foodName: "Unknown Food Item",
            servingSize: "Unknown",
            calories: 0,
            protein: 0,
            carbs: 0,
            fats: 0,
            sugar: 0,
            fiber: 0,
            sodium: 0,
            assessment: "No details available.",
            exclusions: [],
            inclusions: [],
            substitutions: []
          };
      }
      
      setNutritionData(data);
      setLoading(false);
      
      // Save full details in history item so it can be loaded directly later
      const sampleItem = SAMPLE_FOODS.find(s => s.id === sampleId);
      if (sampleItem) {
        saveToHistory({ ...data, verdict: data.verdict }, sampleItem.url, goalId);
      }
    }, 1200);
  };

  // --- Real Gemini API Call ---
  const analyzeFoodImage = async (base64Image, mimeType, goalId = selectedGoal) => {
    if (!apiKey) {
      setError("Please input and save a Gemini API Key to scan custom images.");
      return;
    }
    
    setLoading(true);
    setError(null);
    setDemoModeActive(false);
    
    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      // Use gemini-3.5-flash as default fast multimodal model
      const model = genAI.getGenerativeModel({ 
        model: "gemini-3.5-flash",
        generationConfig: { responseMimeType: "application/json" }
      });
      
      // Extract clean base64 data (without the 'data:image/...;base64,' prefix)
      const base64DataOnly = base64Image.split(',')[1];
      
      const goalLabel = GOALS.find(g => g.id === goalId)?.label || "Balanced Diet";
      
      const prompt = `You are an expert dietitian and AI food scanner. 
Analyze the food image provided and evaluate its nutritional value in the context of the user's specific health and diet goal: "${goalLabel}" (Goal code: ${goalId}).
Identify the food, estimate its serving size (e.g. 1 bowl, 250g, 1 slice, etc.), and calculate its core nutritional metrics (calories in kcal, protein in grams, carbs in grams, fats in grams, sugar in grams, fiber in grams, sodium in milligrams).
Evaluate the healthiness of this food specifically for the user's goal ("${goalLabel}"). Give it an overall health score from 1 to 100, and a verdict:
- "GOOD" (matches their goal well, highly nutritious)
- "CAUTION" (moderately healthy, needs portions checked or minor modifications for this goal)
- "AVOID" (highly unhealthy or directly conflicts with their goal)

Provide the analysis strictly in JSON format matching this schema:
{
  "foodName": "Name of the food identified",
  "servingSize": "Estimated serving size (e.g. 1 bowl, 250g, 1 slice)",
  "healthScore": 85, // Integer 1-100
  "verdict": "GOOD", // MUST be exactly "GOOD", "CAUTION", or "AVOID"
  "verdictReason": "A brief, 1-2 sentence explanation of why this verdict and health score was given based on their goal.",
  "calories": 350, // estimated calories in kcal (integer)
  "protein": 12, // estimated protein in grams (integer)
  "carbs": 45, // estimated carbs in grams (integer)
  "fats": 10, // estimated fats in grams (integer)
  "sugar": 5, // estimated sugar in grams (integer)
  "fiber": 6, // estimated fiber in grams (integer)
  "sodium": 340, // estimated sodium in milligrams (integer)
  "assessment": "A summary explaining how this food affects the body and why it fits (or conflicts with) their fitness/health goal.",
  "exclusions": [
    {
      "item": "specific ingredient/portion in this food to exclude or minimize",
      "reason": "why this should be excluded or limited",
      "impact": "High" // "High", "Medium", or "Low"
    }
  ],
  "inclusions": [
    {
      "item": "specific ingredient or side to include or add to this food",
      "reason": "how it improves the meal nutritionally",
      "impact": "High" // "High", "Medium", or "Low"
    }
  ],
  "substitutions": [
    {
      "original": "unhealthy component in this food to replace",
      "replacement": "healthy alternative",
      "benefit": "benefit of making this switch"
    }
  ]
}

Respond ONLY with the JSON. Do not include markdown code block formatting (e.g. do not wrap in \`\`\`json).`;

      const result = await model.generateContent([
        prompt,
        {
          inlineData: {
            data: base64DataOnly,
            mimeType: mimeType
          }
        }
      ]);
      
      const responseText = result.response.text();
      const parsedData = JSON.parse(responseText);
      
      // Save details to state
      setNutritionData(parsedData);
      
      // Save to history
      saveToHistory({ ...parsedData, verdict: parsedData.verdict, fullDetails: parsedData }, base64Image, goalId);
      
    } catch (err) {
      console.error("Gemini API Error:", err);
      let errMsg = "An error occurred while analyzing the image. ";
      if (err.message && err.message.includes("API key")) {
        errMsg += "Please verify that your Gemini API key is valid.";
      } else {
        errMsg += err.message || "Please check your network and try again.";
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleScanClick = () => {
    if (!selectedImage) return;
    analyzeFoodImage(selectedImage, imageType, selectedGoal);
  };

  // --- Dynamic Color Calculators ---
  const getVerdictColor = (verdict) => {
    switch (verdict?.toUpperCase()) {
      case 'GOOD': return 'good';
      case 'CAUTION': return 'caution';
      case 'AVOID': return 'avoid';
      default: return 'good';
    }
  };

  // Calculate DashOffset for Circle SVG
  // Radius is 38, Circumference is 2 * PI * 38 = ~238.76
  const strokeCircumference = 2 * Math.PI * 38;
  const strokeDashoffset = nutritionData ? strokeCircumference - (nutritionData.healthScore / 100) * strokeCircumference : strokeCircumference;

  // Max bounds for nutrition progress bars to display percentage logic
  const getMacroPercentage = (value, type) => {
    // Arbitrary reasonable max values for food portions
    const limits = { calories: 1200, protein: 60, carbs: 120, fats: 60 };
    const max = limits[type] || 100;
    return Math.min(100, Math.round((value / max) * 100));
  };

  const getMacroColor = (type) => {
    switch(type) {
      case 'calories': return '#f59e0b'; // Amber
      case 'protein': return '#10b981'; // Emerald
      case 'carbs': return '#3b82f6'; // Blue
      case 'fats': return '#8b5cf6'; // Purple
      default: return '#64748b';
    }
  };

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="logo-container">
          <div className="logo-dot"></div>
          <h1 className="app-title">NutriScan AI</h1>
        </div>
        
        <button 
          id="api-badge"
          className={`api-status-badge ${isApiSaved ? 'configured' : 'missing'}`}
          onClick={() => {
            if (isApiSaved) {
              const confirmClear = window.confirm("Do you want to clear your stored Gemini API Key?");
              if (confirmClear) handleClearApiKey();
            } else {
              document.getElementById('api-key-input')?.focus();
            }
          }}
        >
          <Lock size={14} />
          <span>{isApiSaved ? 'Gemini Active' : 'Configure API Key'}</span>
        </button>
      </header>

      {/* Main Grid */}
      <main className="dashboard-grid">
        
        {/* Left Sidebar: Controls & Capture */}
        <section className="dashboard-sidebar" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* API Setup (collapsible/always present) */}
          <div className="card api-setup-panel" id="api-panel">
            <h2 className="card-title">
              <Lock size={18} className="upload-icon" style={{ color: 'var(--accent-primary)' }} />
              <span>Gemini Settings</span>
            </h2>
            
            {isApiSaved ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <div style={{ color: 'var(--text-secondary)' }}>
                  <p style={{ fontWeight: 600, color: 'var(--color-good)' }}>API Key Configured</p>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Stored locally in browser</p>
                </div>
                <button 
                  className="btn btn-secondary" 
                  onClick={handleClearApiKey} 
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem', flex: 'none' }}
                  id="clear-api-btn"
                >
                  Clear Key
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveApiKey} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div className="form-group">
                  <label htmlFor="api-key-input" className="form-label">Enter Gemini API Key</label>
                  <div className="input-container">
                    <input 
                      type={showKey ? "text" : "password"}
                      id="api-key-input"
                      className="input-field"
                      placeholder="AIzaSy..."
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                    />
                    <button 
                      type="button"
                      className="input-icon-btn"
                      onClick={() => setShowKey(!showKey)}
                      title={showKey ? "Hide key" : "Show key"}
                      id="toggle-pwd-btn"
                    >
                      {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <span className="api-hint">
                    API keys are only stored locally on your device and are sent directly to the official Google Gemini endpoint.
                  </span>
                </div>
                <button 
                  type="submit" 
                  className="btn btn-primary" 
                  disabled={!apiKey.trim()}
                  style={{ padding: '0.5rem' }}
                  id="save-api-btn"
                >
                  Save API Key
                </button>
              </form>
            )}
          </div>

          {/* Goal Selector */}
          <div className="card goal-selector">
            <h2 className="card-title">
              <Activity size={18} style={{ color: 'var(--accent-primary)' }} />
              <span>Select Diet Goal</span>
            </h2>
            <div className="goal-grid">
              {GOALS.map((goal) => (
                <button
                  key={goal.id}
                  id={`goal-btn-${goal.id}`}
                  className={`goal-btn ${selectedGoal === goal.id ? 'active' : ''}`}
                  onClick={() => handleGoalChange(goal.id)}
                  title={goal.desc}
                >
                  {goal.label}
                </button>
              ))}
            </div>
          </div>

          {/* Image Capture Box */}
          <div className="card capture-card">
            <h2 className="card-title">
              <Camera size={18} style={{ color: 'var(--accent-primary)' }} />
              <span>Input Food Photo</span>
            </h2>

            {/* Selector mode */}
            <div className="mode-selector">
              <button 
                id="mode-upload-btn"
                className={`mode-btn ${captureMode === 'upload' ? 'active' : ''}`}
                onClick={() => { setCaptureMode('upload'); stopCamera(); }}
              >
                <Upload size={14} />
                <span>Upload</span>
              </button>
              <button 
                id="mode-camera-btn"
                className={`mode-btn ${captureMode === 'camera' ? 'active' : ''}`}
                onClick={startCamera}
              >
                <Camera size={14} />
                <span>Camera</span>
              </button>
            </div>

            {/* Interactive zone */}
            {selectedImage ? (
              <div className="preview-container">
                <img src={selectedImage} className="preview-image" alt="Selected food preview" />
                <div className="preview-overlay">
                  <button className="remove-btn" onClick={removeSelectedImage} id="remove-preview-btn">
                    <X size={16} />
                  </button>
                  <span style={{ fontSize: '0.75rem', background: 'rgba(9, 13, 22, 0.7)', padding: '2px 8px', borderRadius: '4px', alignSelf: 'flex-start', color: '#fff' }}>
                    {isSampleImage ? 'Sample Food loaded' : 'Custom Image loaded'}
                  </span>
                </div>
              </div>
            ) : captureMode === 'camera' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div className="camera-container">
                  {cameraActive ? (
                    <>
                      <video ref={videoRef} className="camera-video" playsInline muted></video>
                      <div className="camera-overlay">
                        <div className="camera-scan-box">
                          <div className="camera-scan-line"></div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      {cameraError ? cameraError : 'Starting camera...'}
                    </div>
                  )}
                </div>
                {cameraActive && (
                  <div className="camera-controls">
                    <button className="btn btn-primary" onClick={capturePhoto} id="snap-photo-btn">
                      Capture Photo
                    </button>
                    <button className="btn btn-secondary" onClick={() => { stopCamera(); setCaptureMode('upload'); }} id="cancel-camera-btn">
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div 
                className="upload-dropzone"
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                id="dropzone"
              >
                <Upload size={32} className="upload-icon" />
                <div className="upload-text">
                  <p>Drag and drop image here</p>
                  <span>or click to browse from device</span>
                </div>
                <input 
                  type="file" 
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  accept="image/*"
                  onChange={handleFileSelect}
                  id="file-input"
                />
              </div>
            )}

            {/* Scan triggers */}
            {selectedImage && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                {!isApiSaved && !isSampleImage ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(245, 158, 11, 0.2)', backgroundColor: 'rgba(245, 158, 11, 0.05)', fontSize: '0.8rem', color: 'var(--color-caution)' }}>
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <span>Please enter a Gemini API Key in Settings above to analyze custom images.</span>
                  </div>
                ) : null}
                <button
                  id="scan-food-btn"
                  className="btn btn-primary"
                  onClick={handleScanClick}
                  disabled={loading || (!isApiSaved && !isSampleImage)}
                >
                  {loading ? (
                    <>
                      <RefreshCw size={16} className="animate-pulse-custom" />
                      <span>Scanning Food...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      <span>Analyze Nutritional Value</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Sample Grid */}
            <div className="samples-section">
              <span className="samples-title">Try Demos (No API Key Required)</span>
              <div className="samples-grid">
                {SAMPLE_FOODS.map((sample) => (
                  <button 
                    key={sample.id}
                    className="sample-thumbnail"
                    onClick={() => handleSelectSample(sample)}
                    title={`Test with ${sample.name}`}
                    id={`sample-${sample.id}`}
                  >
                    <img src={sample.url} alt={sample.name} />
                    <div className="sample-label">{sample.name}</div>
                  </button>
                ))}
              </div>
            </div>

          </div>

          {/* History Panel */}
          {scanHistory.length > 0 && (
            <div className="card history-section">
              <div className="history-header">
                <span className="history-title">Recent Scans</span>
                <button className="clear-history-btn" onClick={clearHistory} id="clear-history-btn">
                  Clear
                </button>
              </div>
              <div className="history-list">
                {scanHistory.map((item) => (
                  <div 
                    key={item.id}
                    className="history-item"
                    onClick={() => loadHistoryItem(item)}
                    id={`history-${item.id}`}
                  >
                    <img src={item.image} className="history-item-thumb" alt={item.foodName} />
                    <div className="history-item-info">
                      <div className="history-item-name">{item.foodName}</div>
                      <div className="history-item-meta">
                        <span>{item.calories} kcal</span>
                        <span className={`history-badge ${getVerdictColor(item.verdict)}`}>
                          {item.verdict}
                        </span>
                      </div>
                    </div>
                    <ArrowRight size={14} className="sub-arrow" />
                  </div>
                ))}
              </div>
            </div>
          )}

        </section>

        {/* Right Area: Nutrition Dashboard Output */}
        <section className="dashboard-results">
          
          <div className="card results-card" style={{ height: '100%' }}>
            
            {error && (
              <div style={{ padding: '1rem', border: '1px solid rgba(239, 68, 68, 0.3)', backgroundColor: 'rgba(239, 68, 68, 0.05)', borderRadius: '10px', display: 'flex', gap: '0.75rem', color: 'var(--color-avoid)', fontSize: '0.9rem', marginBottom: '1rem' }} id="error-banner">
                <ShieldAlert size={18} style={{ flexShrink: 0 }} />
                <div>
                  <h4 style={{ fontWeight: 600, marginBottom: '0.25rem' }}>Analysis Failed</h4>
                  <p>{error}</p>
                </div>
              </div>
            )}

            {loading ? (
              <div className="loading-container">
                <div className="scanning-halo">
                  <Activity className="scanning-icon animate-pulse-custom" />
                </div>
                <div className="loading-text">
                  <h3>Analyzing Food Image</h3>
                  <p>Estimating macros, ingredients, and health verdict based on selected goal...</p>
                </div>
              </div>
            ) : nutritionData ? (
              
              /* Results Dashboard Output */
              <div className="results-dashboard">
                
                {/* Demo Notification Badge */}
                {demoModeActive && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid rgba(139, 92, 246, 0.25)', backgroundColor: 'rgba(139, 92, 246, 0.05)', fontSize: '0.8rem', color: '#c084fc' }}>
                    <Info size={14} style={{ flexShrink: 0 }} />
                    <span>Running in Demo Mode. To analyze custom food images, please enter a Gemini API Key.</span>
                  </div>
                )}

                {/* Verdict Card */}
                <div className={`verdict-header ${getVerdictColor(nutritionData.verdict)}`}>
                  {/* Gauge */}
                  <div className="score-circle-container">
                    <svg className="score-svg">
                      <circle className="score-circle-bg" cx="45" cy="45" r="38"></circle>
                      <circle 
                        className={`score-circle-fill ${getVerdictColor(nutritionData.verdict)}`} 
                        cx="45" 
                        cy="45" 
                        r="38"
                        strokeDasharray={strokeCircumference}
                        strokeDashoffset={strokeDashoffset}
                      ></circle>
                    </svg>
                    <div className="score-text">
                      <span className="score-number">{nutritionData.healthScore}</span>
                      <span className="score-label">Score</span>
                    </div>
                  </div>
                  
                  {/* Details */}
                  <div className="verdict-details">
                    <span className={`verdict-tag ${getVerdictColor(nutritionData.verdict)}`}>
                      Verdict: {nutritionData.verdict}
                    </span>
                    <h3 className="food-title">{nutritionData.foodName}</h3>
                    {nutritionData.servingSize && (
                      <p className="serving-info">Serving Size: {nutritionData.servingSize}</p>
                    )}
                    <p className="verdict-summary-text" style={{ marginTop: '0.4rem' }}>
                      {nutritionData.verdictReason}
                    </p>
                  </div>
                </div>

                {/* Core Macros Grid */}
                <div className="macros-grid">
                  {[
                    { id: 'calories', label: 'Calories', val: nutritionData.calories, unit: 'kcal' },
                    { id: 'protein', label: 'Protein', val: nutritionData.protein, unit: 'g' },
                    { id: 'carbs', label: 'Carbs', val: nutritionData.carbs, unit: 'g' },
                    { id: 'fats', label: 'Fats', val: nutritionData.fats, unit: 'g' }
                  ].map(macro => (
                    <div key={macro.id} className="macro-box" id={`macro-${macro.id}`}>
                      <div className="macro-header">
                        <span className="macro-name">{macro.label}</span>
                        <span className="macro-name" style={{ fontSize: '0.7rem' }}>
                          {macro.id === 'calories' ? 'Est.' : 'of limit'}
                        </span>
                      </div>
                      <div className="macro-value">
                        {macro.val}<span style={{ fontSize: '0.8rem', marginLeft: '2px', fontWeight: 500 }}>{macro.unit}</span>
                      </div>
                      <div className="macro-progress-bar">
                        <div 
                          className="macro-progress-fill" 
                          style={{ 
                            width: `${getMacroPercentage(macro.val, macro.id)}%`, 
                            backgroundColor: getMacroColor(macro.id) 
                          }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Micronutrients and limit tags */}
                <div className="micros-strip">
                  <div className="micro-item">
                    <span className="micro-label">Sugar</span>
                    <span className="micro-value">{nutritionData.sugar}g</span>
                  </div>
                  <div className="micro-item" style={{ borderLeft: '1px solid var(--border-color)', borderRight: '1px solid var(--border-color)' }}>
                    <span className="micro-label">Fiber</span>
                    <span className="micro-value">{nutritionData.fiber}g</span>
                  </div>
                  <div className="micro-item">
                    <span className="micro-label">Sodium</span>
                    <span className="micro-value">{nutritionData.sodium}mg</span>
                  </div>
                </div>

                {/* Health Assessment Text */}
                <div className="assessment-section">
                  <h4>Health Assessment</h4>
                  <p className="assessment-text">{nutritionData.assessment}</p>
                </div>

                {/* Exclusions / Inclusions / Substitutions */}
                <div>
                  <div className="tabs-container">
                    <button 
                      id="tab-exclude"
                      className={`tab-btn ${activeTab === 'exclude' ? 'active' : ''}`}
                      onClick={() => setActiveTab('exclude')}
                    >
                      Exclusions / Limits ({nutritionData.exclusions?.length || 0})
                    </button>
                    <button 
                      id="tab-include"
                      className={`tab-btn ${activeTab === 'include' ? 'active' : ''}`}
                      onClick={() => setActiveTab('include')}
                    >
                      Inclusions / Additions ({nutritionData.inclusions?.length || 0})
                    </button>
                    <button 
                      id="tab-substitute"
                      className={`tab-btn ${activeTab === 'substitute' ? 'active' : ''}`}
                      onClick={() => setActiveTab('substitute')}
                    >
                      Smart Swaps ({nutritionData.substitutions?.length || 0})
                    </button>
                  </div>

                  <div className="tab-body">
                    {activeTab === 'exclude' && (
                      <div className="tab-content">
                        {nutritionData.exclusions && nutritionData.exclusions.length > 0 ? (
                          nutritionData.exclusions.map((exc, idx) => (
                            <div key={idx} className="rec-item exclude fade-in-element">
                              <div className="rec-icon-wrapper">
                                <MinusCircle size={18} />
                              </div>
                              <div className="rec-info">
                                <div className="rec-name">{exc.item}</div>
                                <div className="rec-desc">{exc.reason}</div>
                              </div>
                              <span className={`rec-impact-badge ${exc.impact?.toLowerCase() || 'medium'}`}>
                                {exc.impact || 'Medium'} Impact
                              </span>
                            </div>
                          ))
                        ) : (
                          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>
                            No specific ingredients need to be excluded for this item under the selected goal.
                          </p>
                        )}
                      </div>
                    )}

                    {activeTab === 'include' && (
                      <div className="tab-content">
                        {nutritionData.inclusions && nutritionData.inclusions.length > 0 ? (
                          nutritionData.inclusions.map((inc, idx) => (
                            <div key={idx} className="rec-item include fade-in-element">
                              <div className="rec-icon-wrapper">
                                <PlusCircle size={18} />
                              </div>
                              <div className="rec-info">
                                <div className="rec-name">{inc.item}</div>
                                <div className="rec-desc">{inc.reason}</div>
                              </div>
                              <span className={`rec-impact-badge ${inc.impact?.toLowerCase() || 'medium'}`}>
                                {inc.impact || 'Medium'} Impact
                              </span>
                            </div>
                          ))
                        ) : (
                          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>
                            No essential items suggested to add. This meal is balanced as is.
                          </p>
                        )}
                      </div>
                    )}

                    {activeTab === 'substitute' && (
                      <div className="tab-content">
                        {nutritionData.substitutions && nutritionData.substitutions.length > 0 ? (
                          <div className="sub-grid">
                            {nutritionData.substitutions.map((sub, idx) => (
                              <div key={idx} className="sub-card fade-in-element">
                                <div className="sub-flow">
                                  <span className="sub-original">{sub.original}</span>
                                  <ArrowRight size={14} className="sub-arrow" />
                                  <span className="sub-replacement">
                                    <Check size={14} style={{ color: 'var(--color-good)' }} />
                                    {sub.replacement}
                                  </span>
                                </div>
                                <div className="sub-benefit">{sub.benefit}</div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>
                            No substitution recommendations available for this item.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>

              </div>
            ) : (
              /* Empty Dashboard State */
              <div className="empty-results">
                <Apple className="empty-results-icon" />
                <h3>Waiting for Scan</h3>
                <p>Upload a food image or choose a demo item on the left, then click 'Analyze' to view your diet diagnostics.</p>
              </div>
            )}

          </div>

        </section>

      </main>

      {/* Footer */}
      <footer className="app-footer">
        <p>NutriScan AI Diet Companion • Powered by Google Gemini 3.5 Flash</p>
        <p style={{ fontSize: '0.7rem' }}>
          Disclaimer: This application uses AI for nutritional estimates. These calculations are not medical diagnoses. Consult a health professional for clinical diet choices.
        </p>
      </footer>
    </div>
  );
}

export default App;
