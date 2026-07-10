import streamlit as st
import google.generativeai as genai
from PIL import Image
import json
import base64
import time

# --- Page Configuration ---
st.set_page_config(
    page_title="NutriScan AI - Interactive Food Analyzer",
    page_icon="🍎",
    layout="wide",
    initial_sidebar_state="expanded"
)

# --- Premium Theme Styles Injection ---
st.markdown("""
<style>
    /* Global style overrides */
    .stApp {
        background-color: #090d16;
        color: #f8fafc;
    }
    
    /* Sidebar styling */
    section[data-testid="stSidebar"] {
        background-color: #0f172a;
        border-right: 1px solid #334155;
    }
    
    /* Tab formatting */
    button[data-baseweb="tab"] {
        font-family: 'Outfit', sans-serif;
        font-weight: 600;
        font-size: 1rem;
        color: #94a3b8 !important;
        background-color: transparent !important;
    }
    button[aria-selected="true"] {
        color: #8b5cf6 !important;
        border-bottom-color: #8b5cf6 !important;
    }
    
    /* Titles and text styling */
    h1, h2, h3 {
        font-family: 'Outfit', sans-serif;
        font-weight: 700;
    }
    
    /* Metrics display card */
    .macro-card {
        background-color: #0f172a;
        border: 1px solid #334155;
        border-radius: 12px;
        padding: 15px;
        text-align: center;
        box-shadow: 0 4px 6px rgba(0,0,0,0.15);
        transition: all 0.3s ease;
    }
    .macro-card:hover {
        border-color: #475569;
    }
    .macro-label {
        color: #94a3b8;
        font-size: 0.85rem;
        margin: 0;
        font-weight: 500;
    }
    .macro-value {
        font-size: 1.8rem;
        font-weight: 700;
        margin: 5px 0;
        color: #f8fafc;
    }
    .macro-bar-bg {
        width: 100%;
        height: 5px;
        background-color: rgba(255,255,255,0.05);
        border-radius: 3px;
        overflow: hidden;
    }
    .macro-bar-fill {
        height: 100%;
        border-radius: 3px;
    }
    
    /* Recommendation Card Styling */
    .rec-card {
        background-color: #1e293b;
        border: 1px solid #334155;
        border-radius: 10px;
        padding: 15px;
        margin-bottom: 10px;
        display: flex;
        align-items: flex-start;
        gap: 12px;
    }
    .rec-icon {
        padding: 6px;
        border-radius: 6px;
        font-weight: bold;
        font-size: 1.1rem;
    }
    .rec-info {
        flex: 1;
    }
    .rec-name {
        font-weight: 600;
        font-size: 0.95rem;
        color: #f8fafc;
        margin-bottom: 3px;
    }
    .rec-desc {
        font-size: 0.85rem;
        color: #94a3b8;
        line-height: 1.4;
    }
    .impact-badge {
        font-size: 0.7rem;
        padding: 2px 6px;
        border-radius: 4px;
        font-weight: 700;
        text-transform: uppercase;
    }
</style>
""", unsafe_allow_html=True)

# --- Constants & Demo Data ---
GOALS = {
    'balanced': {'label': 'Balanced Diet', 'desc': 'Optimal ratio of macros for general health.'},
    'weight_loss': {'label': 'Weight Loss', 'desc': 'Calorie control and high fiber for satiety.'},
    'muscle_gain': {'label': 'Muscle Gain', 'desc': 'High protein focus to support muscle recovery.'},
    'low_carb': {'label': 'Keto / Low Carb', 'desc': 'Very low carbs, moderate protein, high healthy fats.'},
    'diabetic': {'label': 'Diabetic-Friendly', 'desc': 'Very low sugar, low glycemic index foods.'},
    'low_sodium': {'label': 'Heart Healthy', 'desc': 'Strict limit on sodium and saturated fats.'}
}

SAMPLE_FOODS = {
    'avocado_toast': {
        'name': 'Avocado Toast & Egg',
        'url': 'https://images.unsplash.com/photo-1541532713592-79a0317b6b77?w=300&auto=format&fit=crop&q=80',
        'calories': 380, 'protein': 14, 'carbs': 32, 'fats': 22, 'sugar': 3, 'fiber': 8, 'sodium': 480
    },
    'cheeseburger': {
        'name': 'Bacon Cheeseburger',
        'url': 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&auto=format&fit=crop&q=80',
        'calories': 850, 'protein': 48, 'carbs': 45, 'fats': 54, 'sugar': 9, 'fiber': 2, 'sodium': 1450
    },
    'quinoa_bowl': {
        'name': 'Quinoa Buddha Bowl',
        'url': 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300&auto=format&fit=crop&q=80',
        'calories': 420, 'protein': 15, 'carbs': 58, 'fats': 16, 'sugar': 5, 'fiber': 12, 'sodium': 350
    },
    'pepperoni_pizza': {
        'name': 'Pepperoni Pizza',
        'url': 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=300&auto=format&fit=crop&q=80',
        'calories': 580, 'protein': 22, 'carbs': 68, 'fats': 24, 'sugar': 6, 'fiber': 3, 'sodium': 1180
    }
}

# --- Session State Initialization ---
if 'api_key' not in st.session_state:
    st.session_state.api_key = ''
if 'history' not in st.session_state:
    st.session_state.history = []
if 'current_analysis' not in st.session_state:
    st.session_state.current_analysis = None
if 'selected_image' not in st.session_state:
    st.session_state.selected_image = None
if 'demo_active' not in st.session_state:
    st.session_state.demo_active = False

# --- Helper Functions ---
def get_mock_data(sample_id, goal_id):
    goal_label = GOALS[goal_id]['label']
    
    if sample_id == 'avocado_toast':
        data = {
            "foodName": "Avocado Toast with Poached Egg",
            "servingSize": "1 slice / 150g",
            "calories": 380, "protein": 14, "carbs": 32, "fats": 22, "sugar": 3, "fiber": 8, "sodium": 480,
            "assessment": f"Avocado toast with a poached egg is an excellent source of healthy monounsaturated fats, dietary fiber, and high-quality protein. Highly recommended for a {goal_label}.",
            "exclusions": [
                {"item": "Excess butter/cooking oil", "reason": "Avocados provide high-quality fats; additional oils add empty calories.", "impact": "Medium"},
                {"item": "Refined white bread base", "reason": "Spikes blood sugars and lacks fiber.", "impact": "High"}
            ],
            "inclusions": [
                {"item": "Spinach or arugula greens", "reason": "Adds folate, iron, and volume without extra carbs.", "impact": "High"},
                {"item": "Chia or pumpkin seeds", "reason": "Enriches the meal with zinc, magnesium, and omega-3s.", "impact": "Medium"}
            ],
            "substitutions": [
                {"original": "White Bread", "replacement": "Whole Grain Sourdough", "benefit": "Lowers glycemic load, increases fiber, and improves digestion."},
                {"original": "Table Salt", "replacement": "Lemon juice & chili flakes", "benefit": "Cuts sodium levels while magnifying natural flavors."}
            ]
        }
        if goal_id == 'weight_loss':
            data["healthScore"] = 82
            data["verdict"] = "GOOD"
        elif goal_id == 'muscle_gain':
            data["healthScore"] = 85
            data["verdict"] = "GOOD"
            data["assessment"] += " Consider adding an extra egg white to hit higher protein macros."
        elif goal_id == 'low_carb':
            data["healthScore"] = 65
            data["verdict"] = "CAUTION"
            data["assessment"] += " The bread carries 30g+ of carbs. Recommend switching to a keto bread or lettuce base."
            data["exclusions"].append({"item": "Traditional wheat bread", "reason": "Too high in carbohydrates for ketosis.", "impact": "High"})
        elif goal_id == 'diabetic':
            data["healthScore"] = 80
            data["verdict"] = "GOOD"
        elif goal_id == 'low_sodium':
            data["healthScore"] = 75
            data["verdict"] = "CAUTION"
            data["exclusions"].append({"item": "Flaky sea salt toppings", "reason": "Quickly elevates sodium concentration.", "impact": "High"})
        else:
            data["healthScore"] = 90
            data["verdict"] = "GOOD"

    elif sample_id == 'cheeseburger':
        data = {
            "foodName": "Double Bacon Cheeseburger",
            "servingSize": "1 burger / 320g",
            "calories": 850, "protein": 48, "carbs": 45, "fats": 54, "sugar": 9, "fiber": 2, "sodium": 1450,
            "assessment": f"This double bacon cheeseburger is extremely dense in saturated fats and sodium. While high in protein, it is generally not optimal for a {goal_label}.",
            "exclusions": [
                {"item": "Processed Bacon strips", "reason": "Contains nitrates and extreme sodium content.", "impact": "High"},
                {"item": "Mayonnaise & heavy burger sauce", "reason": "Adds substantial empty fat calories (approx. 120 kcal).", "impact": "High"},
                {"item": "Double patty portion", "reason": "A single patty provides sufficient protein with half the saturated fat.", "impact": "Medium"}
            ],
            "inclusions": [
                {"item": "Fresh tomatoes, lettuce, red onions", "reason": "Supplies critical potassium and antioxidants.", "impact": "High"}
            ],
            "substitutions": [
                {"original": "Brioche Bun", "replacement": "Lettuce wrap or Whole wheat bun", "benefit": "Significantly lowers glycemic index and calories."},
                {"original": "Bacon / Cheddar", "replacement": "Sliced avocado or tomato relish", "benefit": "Swaps harmful trans-fats for monounsaturated fats and fiber."}
            ]
        }
        if goal_id == 'weight_loss':
            data["healthScore"] = 20
            data["verdict"] = "AVOID"
        elif goal_id == 'muscle_gain':
            data["healthScore"] = 55
            data["verdict"] = "CAUTION"
            data["assessment"] += " Provides 48g of protein, but the accompanying saturated fats (54g) are critically high."
        elif goal_id == 'low_carb':
            data["healthScore"] = 60
            data["verdict"] = "CAUTION"
            data["assessment"] += " High fats and protein fit keto, but the bun adds 45g of carbs. Suggest a lettuce wrap swap."
        elif goal_id == 'diabetic':
            data["healthScore"] = 25
            data["verdict"] = "AVOID"
        elif goal_id == 'low_sodium':
            data["healthScore"] = 15
            data["verdict"] = "AVOID"
        else:
            data["healthScore"] = 32
            data["verdict"] = "AVOID"

    elif sample_id == 'quinoa_bowl':
        data = {
            "foodName": "Quinoa Buddha Bowl with Sweet Potato",
            "servingSize": "1 bowl / 380g",
            "calories": 420, "protein": 15, "carbs": 58, "fats": 16, "sugar": 5, "fiber": 12, "sodium": 350,
            "assessment": f"Highly nutritious plant-based meal. Quinoa provides complete protein, while sweet potatoes offer vitamin A. Perfect match for a {goal_label}.",
            "exclusions": [
                {"item": "Store-bought creamy tahini dressing", "reason": "Often has hidden oils and sugars that skyrocket calories.", "impact": "High"},
                {"item": "Excess dried fruits or sweet glazes", "reason": "Can add heavy simple sugar content.", "impact": "Low"}
            ],
            "inclusions": [
                {"item": "Fresh lemon squeeze & olive oil", "reason": "Aids absorption of fat-soluble vitamins (A, D, E, K).", "impact": "High"},
                {"item": "Hemp seeds or sliced almonds", "reason": "Adds essential healthy omega-3 fatty acids.", "impact": "Medium"}
            ],
            "substitutions": [
                {"original": "Creamy dressing", "replacement": "Lemon tahini (homemade) or balsamic", "benefit": "Provides heart-healthy fats without industrial seed oils."}
            ]
        }
        if goal_id == 'weight_loss':
            data["healthScore"] = 92
            data["verdict"] = "GOOD"
        elif goal_id == 'muscle_gain':
            data["healthScore"] = 80
            data["verdict"] = "GOOD"
            data["assessment"] += " Add tofu, edamame, or grilled chicken to boost muscle-building macros."
            data["inclusions"].insert(0, {"item": "Grilled chicken breast / Tofu", "reason": "Increases protein by 25g+ for muscle synthesis.", "impact": "High"})
        elif goal_id == 'low_carb':
            data["healthScore"] = 35
            data["verdict"] = "AVOID"
            data["assessment"] += " Quinoa, chickpeas, and sweet potatoes are high in carbohydrates (58g), disrupting ketosis."
            data["exclusions"].append({"item": "Quinoa and Sweet Potato base", "reason": "Carbohydrate-dense items that prevent ketosis.", "impact": "High"})
        elif goal_id == 'diabetic':
            data["healthScore"] = 88
            data["verdict"] = "GOOD"
        elif goal_id == 'low_sodium':
            data["healthScore"] = 95
            data["verdict"] = "GOOD"
        else:
            data["healthScore"] = 95
            data["verdict"] = "GOOD"

    elif sample_id == 'pepperoni_pizza':
        data = {
            "foodName": "Pepperoni Pizza Slice",
            "servingSize": "2 slices / 200g",
            "calories": 580, "protein": 22, "carbs": 68, "fats": 24, "sugar": 6, "fiber": 3, "sodium": 1180,
            "assessment": f"This pepperoni pizza is rich in sodium, saturated fats, and fast-acting carbs. It should be consumed in moderation for a {goal_label}.",
            "exclusions": [
                {"item": "Processed Pepperoni slices", "reason": "Processed meat high in sodium, nitrates, and saturated fats.", "impact": "High"},
                {"item": "Stuffed crust or double cheese", "reason": "Drastically elevates sodium and saturated fat content.", "impact": "High"}
            ],
            "inclusions": [
                {"item": "Vegetable toppings (peppers, mushrooms)", "reason": "Adds fiber, vitamins, and minerals.", "impact": "High"},
                {"item": "Side green salad", "reason": "Eating greens first creates a fiber matrix that slows down carb absorption.", "impact": "High"}
            ],
            "substitutions": [
                {"original": "Pepperoni", "replacement": "Grilled chicken breast or sliced tomatoes", "benefit": "Cuts sodium by 60% and lowers saturated fat."},
                {"original": "Refined White Crust", "replacement": "Thin Cauliflower Crust", "benefit": "Reduces carbohydrate density and calories."}
            ]
        }
        if goal_id == 'weight_loss':
            data["healthScore"] = 40; data["verdict"] = "CAUTION"
        elif goal_id == 'muscle_gain':
            data["healthScore"] = 55; data["verdict"] = "CAUTION"
        elif goal_id == 'low_carb':
            data["healthScore"] = 30; data["verdict"] = "AVOID"
        elif goal_id == 'diabetic':
            data["healthScore"] = 35; data["verdict"] = "AVOID"
        elif goal_id == 'low_sodium':
            data["healthScore"] = 20; data["verdict"] = "AVOID"
        else:
            data["healthScore"] = 45; data["verdict"] = "CAUTION"
    else:
        data = None

    return data

def run_gemini_analysis(api_key, goal_id, pil_image):
    try:
        genai.configure(api_key=api_key)
        model = genai.GenerativeModel('gemini-3.5-flash')
        
        goal_label = GOALS[goal_id]['label']
        
        prompt = f"""You are an expert dietitian and AI food scanner. 
Analyze the food image provided and evaluate its nutritional value in the context of the user's specific health and diet goal: "{goal_label}" (Goal code: {goal_id}).
Identify the food, estimate its serving size (e.g. 1 bowl, 250g, 1 slice, etc.), and calculate its core nutritional metrics (calories in kcal, protein in grams, carbs in grams, fats in grams, sugar in grams, fiber in grams, sodium in milligrams).
Evaluate the healthiness of this food specifically for the user's goal ("{goal_label}"). Give it an overall health score from 1 to 100, and a verdict:
- "GOOD" (matches their goal well, highly nutritious)
- "CAUTION" (moderately healthy, needs portions checked or minor modifications for this goal)
- "AVOID" (highly unhealthy or directly conflicts with their goal)

Provide the analysis strictly in JSON format matching this schema:
{{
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
    {{
      "item": "specific ingredient/portion in this food to exclude or minimize",
      "reason": "why this should be excluded or limited",
      "impact": "High" // "High", "Medium", or "Low"
    }}
  ],
  "inclusions": [
    {{
      "item": "specific ingredient or side to include or add to this food",
      "reason": "how it improves the meal nutritionally",
      "impact": "High" // "High", "Medium", or "Low"
    }}
  ],
  "substitutions": [
    {{
      "original": "unhealthy component in this food to replace",
      "replacement": "healthy alternative",
      "benefit": "benefit of making this switch"
    }}
  ]
}}

Respond ONLY with the raw JSON. Do not include markdown code block formatting (e.g. do not wrap in ```json)."""

        response = model.generate_content([prompt, pil_image], generation_config={"response_mime_type": "application/json"})
        parsed_data = json.loads(response.text)
        return parsed_data, None
    except Exception as e:
        return None, str(e)

# --- Sidebar Layout ---
with st.sidebar:
    st.markdown('<div style="display:flex; align-items:center; gap:10px; margin-bottom: 20px;"><div style="width:10px; height:10px; background-color:#10b981; border-radius:50%; box-shadow:0 0 8px #10b981;"></div><h2 style="margin:0; font-size:1.6rem; color:#fff;">NutriScan AI</h2></div>', unsafe_allow_html=True)
    
    # 1. API Settings
    st.markdown("### 🔑 Gemini Settings")
    saved_key = st.text_input("Enter Gemini API Key", type="password", value=st.session_state.api_key, help="Your key is held inside your active session memory and is never stored on third-party servers.")
    if saved_key:
        st.session_state.api_key = saved_key
        st.caption("🟢 API Key loaded in session.")
    else:
        st.caption("🟡 Please input an API key to scan custom images.")
        
    st.markdown("---")
    
    # 2. Fitness Goals
    st.markdown("### 🎯 Select Diet Goal")
    goal_options = list(GOALS.keys())
    selected_goal = st.selectbox(
        "Evaluate suitability for:", 
        options=goal_options, 
        format_func=lambda x: GOALS[x]['label']
    )
    st.caption(f"_{GOALS[selected_goal]['desc']}_")
    
    st.markdown("---")
    
    # 3. History section
    st.markdown("### 📜 Session History")
    if len(st.session_state.history) > 0:
        if st.button("🗑️ Clear History", use_container_width=True):
            st.session_state.history = []
            st.session_state.current_analysis = None
            st.rerun()
        
        for idx, item in enumerate(st.session_state.history):
            badge_color = "#10b981" if item['verdict'] == "GOOD" else "#f59e0b" if item['verdict'] == "CAUTION" else "#ef4444"
            if st.button(f"🍽️ {item['foodName']} ({item['calories']} kcal)", key=f"hist_{idx}", use_container_width=True):
                st.session_state.current_analysis = item['details']
                st.session_state.selected_image = item['image']
                st.session_state.demo_active = item['demo']
                st.rerun()
    else:
        st.write("No food scanned yet in this session.")

# --- Main Grid UI ---
col1, col2 = st.columns([1, 1.4], gap="large")

with col1:
    st.markdown("## 📸 Input Food Photo")
    
    # Selection Mode for Photo Source
    source_mode = st.radio(
        "Choose photo source:",
        options=["Upload File", "Use Webcam", "Demo Library"],
        horizontal=True
    )
    
    image_to_process = None
    demo_selected = None
    
    if source_mode == "Upload File":
        uploaded_file = st.file_uploader("Drop your food image here", type=["jpg", "jpeg", "png", "webp"])
        if uploaded_file:
            image_to_process = Image.open(uploaded_file)
            st.image(image_to_process, caption="Uploaded Image Preview", use_column_width=True)
            st.session_state.selected_image = image_to_process
            st.session_state.demo_active = False
            
    elif source_mode == "Use Webcam":
        camera_file = st.camera_input("Position your meal in front of the lens")
        if camera_file:
            image_to_process = Image.open(camera_file)
            st.session_state.selected_image = image_to_process
            st.session_state.demo_active = False
            
    else:  # Demo Library
        st.markdown("<p style='font-size:0.85rem; color:#94a3b8; margin-top:-10px;'>Try out full mock analytics instantly without needing an API Key:</p>", unsafe_allow_html=True)
        demo_cols = st.columns(2)
        for i, (key, info) in enumerate(SAMPLE_FOODS.items()):
            btn_col = demo_cols[i % 2]
            if btn_col.button(info['name'], use_container_width=True):
                demo_selected = key
                st.session_state.demo_active = True
                
        if st.session_state.demo_active and st.session_state.selected_image is not None and not image_to_process:
            # Displays the demo image placeholder using remote URL
            # Note: streamlit doesn't easily show online image urls directly in camera placeholder unless specified
            # We will show the active demo image
            st.caption("Loaded Active Demo Image:")
            
    # Trigger Button for Analysis
    if source_mode != "Demo Library" and st.session_state.selected_image:
        if not st.session_state.api_key:
            st.warning("⚠️ API Key is missing. Enter a key in the sidebar, or use the 'Demo Library' to preview features.")
            analyze_disabled = True
        else:
            analyze_disabled = False
            
        if st.button("⚡ Analyze Nutritional Value", use_container_width=True, disabled=analyze_disabled):
            with st.spinner("🧠 Scanning food structure and calculating metrics..."):
                analysis_results, error_msg = run_gemini_analysis(
                    st.session_state.api_key, 
                    selected_goal, 
                    st.session_state.selected_image
                )
                if error_msg:
                    st.error(f"Analysis Failed: {error_msg}")
                else:
                    st.session_state.current_analysis = analysis_results
                    
                    # Add to history
                    hist_item = {
                        "foodName": analysis_results['foodName'],
                        "calories": analysis_results['calories'],
                        "verdict": analysis_results['verdict'],
                        "image": st.session_state.selected_image,
                        "details": analysis_results,
                        "demo": False
                    }
                    # Filter existing and append
                    st.session_state.history = [hist_item] + [h for h in st.session_state.history if h['foodName'] != hist_item['foodName']]
                    st.rerun()

    # If demo button was clicked, run mock analysis
    if demo_selected:
        with st.spinner("Simulating Scan..."):
            time.sleep(0.8) # Quick simulation delay
            mock_data = get_mock_data(demo_selected, selected_goal)
            st.session_state.current_analysis = mock_data
            
            # Save dummy image URL in history
            hist_item = {
                "foodName": mock_data['foodName'],
                "calories": mock_data['calories'],
                "verdict": mock_data['verdict'],
                "image": None,
                "details": mock_data,
                "demo": True
            }
            st.session_state.history = [hist_item] + [h for h in st.session_state.history if h['foodName'] != hist_item['foodName']]
            st.rerun()

with col2:
    st.markdown("## 📊 Nutrition Diagnostics")
    
    # Reload analysis dynamically if goal is updated on a demo item
    if st.session_state.current_analysis and st.session_state.demo_active:
        # Re-calc mock data for current goal
        food_name = st.session_state.current_analysis['foodName']
        # Find matching key
        sample_key = next((k for k, v in SAMPLE_FOODS.items() if v['name'] in food_name or food_name in v['name']), None)
        if sample_key:
            st.session_state.current_analysis = get_mock_data(sample_key, selected_goal)

    res = st.session_state.current_analysis
    
    if res:
        # Verdict theme
        verdict = res.get('verdict', 'GOOD').upper()
        verdict_color = "#10b981" if verdict == "GOOD" else "#f59e0b" if verdict == "CAUTION" else "#ef4444"
        verdict_glow = "rgba(16, 185, 129, 0.25)" if verdict == "GOOD" else "rgba(245, 158, 11, 0.25)" if verdict == "CAUTION" else "rgba(239, 68, 68, 0.25)"
        
        # Display Demo Notice
        if st.session_state.demo_active:
            st.info("ℹ️ Running in Demo Mode. To scan custom plates, configure your Gemini API Key in the sidebar.")
            
        # Header Badge card
        st.markdown(f"""
        <div style="display: flex; align-items: center; gap: 20px; background: linear-gradient(135deg, {verdict_color}1a 0%, #090d16 100%); border: 1px solid {verdict_color}4d; border-radius: 16px; padding: 20px; margin-bottom: 20px; box-shadow: 0 4px 10px {verdict_glow};">
             <div style="position: relative; width: 75px; height: 75px; display: flex; flex-direction:column; align-items: center; justify-content: center; background-color: #090d16; border-radius: 50%; border: 4px solid {verdict_color}; box-shadow: 0 0 10px {verdict_color}80;">
                <span style="font-size: 1.5rem; font-weight: bold; color: #fff; line-height: 1;">{res['healthScore']}</span>
                <span style="font-size: 0.55rem; color: #94a3b8; text-transform:uppercase;">Score</span>
             </div>
             <div>
                <span style="font-size: 0.75rem; font-weight: 800; color: {verdict_color}; text-transform: uppercase; letter-spacing: 1px;">Verdict: {verdict}</span>
                <h2 style="font-size: 1.4rem; font-weight: 700; color: #fff; margin: 2px 0; font-family: 'Outfit', sans-serif;">{res['foodName']}</h2>
                <p style="font-size: 0.8rem; color: #94a3b8; margin: 0;">Portion size: {res.get('servingSize', '1 portion')}</p>
             </div>
        </div>
        """, unsafe_allow_html=True)
        
        # Verdict justification text
        st.markdown(f"**Justification:** {res['verdictReason']}")
        st.markdown("---")
        
        # Core Macros Columns
        st.markdown("### 🧬 Macronutrients")
        macro_cols = st.columns(4)
        
        macros_defs = [
            {'id': 'calories', 'label': 'Calories', 'val': res['calories'], 'unit': 'kcal', 'color': '#f59e0b', 'max': 1000},
            {'id': 'protein', 'label': 'Protein', 'val': res['protein'], 'unit': 'g', 'color': '#10b981', 'max': 60},
            {'id': 'carbs', 'label': 'Carbohydrates', 'val': res['carbs'], 'unit': 'g', 'color': '#3b82f6', 'max': 120},
            {'id': 'fats', 'label': 'Total Fats', 'val': res['fats'], 'unit': 'g', 'color': '#8b5cf6', 'max': 60}
        ]
        
        for idx, m in enumerate(macros_defs):
            with macro_cols[idx]:
                pct = min(100, int((m['val'] / m['max']) * 100))
                st.markdown(f"""
                <div class="macro-card">
                    <p class="macro-label">{m['label']}</p>
                    <p class="macro-value">{m['val']}<span style="font-size: 0.8rem; font-weight:500; margin-left:2px; color:#94a3b8;">{m['unit']}</span></p>
                    <div class="macro-bar-bg">
                        <div class="macro-bar-fill" style="width: {pct}%; background-color: {m['color']};"></div>
                    </div>
                </div>
                """, unsafe_allow_html=True)
                
        st.write("")
        
        # Micro nutrients columns
        micro_cols = st.columns(3)
        with micro_cols[0]:
            st.markdown(f"<div style='text-align:center; padding:10px; border:1px solid #334155; border-radius:8px; background-color:#0f172a;'><p style='color:#94a3b8; font-size:0.8rem; margin:0;'>Sugar</p><h4 style='color:#f8fafc; font-size:1.1rem; margin:5px 0;'>{res['sugar']}g</h4></div>", unsafe_allow_html=True)
        with micro_cols[1]:
            st.markdown(f"<div style='text-align:center; padding:10px; border:1px solid #334155; border-radius:8px; background-color:#0f172a;'><p style='color:#94a3b8; font-size:0.8rem; margin:0;'>Dietary Fiber</p><h4 style='color:#f8fafc; font-size:1.1rem; margin:5px 0;'>{res['fiber']}g</h4></div>", unsafe_allow_html=True)
        with micro_cols[2]:
            st.markdown(f"<div style='text-align:center; padding:10px; border:1px solid #334155; border-radius:8px; background-color:#0f172a;'><p style='color:#94a3b8; font-size:0.8rem; margin:0;'>Sodium</p><h4 style='color:#f8fafc; font-size:1.1rem; margin:5px 0;'>{res['sodium']}mg</h4></div>", unsafe_allow_html=True)
            
        st.markdown("---")
        
        # Detailed health profile
        st.markdown("### 📊 Health Assessment")
        st.info(res['assessment'])
        
        # Exclusions / Inclusions / Swaps Tabs
        tab_ex, tab_in, tab_swap = st.tabs(["Exclusions / Limits", "Inclusions / Additions", "Smart Swaps"])
        
        with tab_ex:
            exclusions = res.get('exclusions', [])
            if len(exclusions) > 0:
                for item in exclusions:
                    impact = item.get('impact', 'Medium')
                    badge_color = "#f87171" if impact == "High" else "#fbbf24" if impact == "Medium" else "#34d399"
                    st.markdown(f"""
                    <div class="rec-card">
                        <div class="rec-icon" style="background-color: rgba(239, 68, 68, 0.15); color: #ef4444;">➖</div>
                        <div class="rec-info">
                            <div class="rec-name">{item['item']} <span class="impact-badge" style="background-color: rgba(239,68,68,0.15); color: {badge_color};">{impact} Impact</span></div>
                            <div class="rec-desc">{item['reason']}</div>
                        </div>
                    </div>
                    """, unsafe_allow_html=True)
            else:
                st.write("No ingredients to limit. This food is completely suited as is.")
                
        with tab_in:
            inclusions = res.get('inclusions', [])
            if len(inclusions) > 0:
                for item in inclusions:
                    impact = item.get('impact', 'Medium')
                    badge_color = "#f87171" if impact == "High" else "#fbbf24" if impact == "Medium" else "#34d399"
                    st.markdown(f"""
                    <div class="rec-card">
                        <div class="rec-icon" style="background-color: rgba(16, 185, 129, 0.15); color: #10b981;">➕</div>
                        <div class="rec-info">
                            <div class="rec-name">{item['item']} <span class="impact-badge" style="background-color: rgba(16,185,129,0.15); color: {badge_color};">{impact} Impact</span></div>
                            <div class="rec-desc">{item['reason']}</div>
                        </div>
                    </div>
                    """, unsafe_allow_html=True)
            else:
                st.write("This item needs no adjustments to fit into your goals.")
                
        with tab_swap:
            substitutions = res.get('substitutions', [])
            if len(substitutions) > 0:
                swap_cols = st.columns(2)
                for i, sub in enumerate(substitutions):
                    with swap_cols[i % 2]:
                        st.markdown(f"""
                        <div style="background-color: #0f172a; border: 1px solid #334155; border-radius: 10px; padding: 15px; margin-bottom: 10px; min-height: 120px;">
                            <div style="display:flex; align-items:center; gap:8px; margin-bottom: 8px;">
                                <span style="text-decoration: line-through; color: #94a3b8; font-size: 0.85rem;">{sub['original']}</span>
                                <span style="color:#64748b;">➡️</span>
                                <span style="font-weight: 700; color: #10b981; font-size: 0.95rem;">{sub['replacement']}</span>
                            </div>
                            <p style="font-size: 0.8rem; color: #94a3b8; margin: 0; line-height: 1.4; border-top: 1px dashed #334155; padding-top: 8px;">{sub['benefit']}</p>
                        </div>
                        """, unsafe_allow_html=True)
            else:
                st.write("No ingredient swap recommendations for this meal.")
                
    else:
        # Empty Diagnostics State
        st.markdown("""
        <div style="text-align: center; padding: 120px 20px; color: #64748b; border: 2px dashed #334155; border-radius: 16px; background-color: rgba(15, 23, 42, 0.2);">
            <p style="font-size: 3rem; margin:0;">🍎</p>
            <h3 style="color:#94a3b8; font-family:'Outfit';">Waiting for Scan</h3>
            <p style="font-size: 0.9rem; max-width: 320px; margin: 5px auto 0 auto;">Upload a food image or choose a demo item on the left, then click 'Analyze' to view your diet diagnostics.</p>
        </div>
        """, unsafe_allow_html=True)

# --- Footer ---
st.markdown("---")
st.markdown("""
<div style="text-align: center; color: #64748b; font-size: 0.8rem; padding: 15px 0;">
    <p>NutriScan AI Diet Companion • Powered by Google Gemini 3.5 Flash & Streamlit</p>
    <p style="font-size: 0.7rem; margin-top: 3px;">Disclaimer: This application uses AI for nutritional estimates. These calculations are not medical diagnoses. Consult a health professional for clinical diet choices.</p>
</div>
""", unsafe_allow_html=True)
