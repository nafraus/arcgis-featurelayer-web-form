from flask import Flask, request, Response, send_from_directory
import requests
import json
import os
from datetime import datetime

with open("arcgis_apikey.txt", "r") as f:
    API_KEY = f.read().strip()

app = Flask(__name__, static_folder="static")

cached_client_name_domain = None

@app.route("/")
def index():
    return send_from_directory("static", "index.html")

@app.route("/api/parcel", methods=["GET"])
def parcel():
    x = float(request.args.get("x"))
    y = float(request.args.get("y"))

    print(x)
    print(y)

    geometry = {
        "x": x,
        "y": y,
        "spatialReference":{"wkid":4326}
    }

    PLSS_params = {
        "where": "1=1",
        "timeRelation" : "esriTimeRelationOverlaps",
        "geometry" : json.dumps(geometry),
        "units" : "esriSRUnit_Foot",
        "geometryType" : "esriGeometryPoint",
        "inSR": "4326",
        "spatialRel": "esriSpatialRelIntersects",
        "outFields" : "*",
        "returnGeometry" : "false",
        "f": "json" 
    }

    PLSS_URL = "https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer/3/query"

    print(PLSS_params)

    response = requests.get(PLSS_URL, params=PLSS_params)
    response.raise_for_status()

    return response.json()

@app.route("/api/submit-form", methods=["POST"])
def submit_form():
    print("Form submission")
    try:
        data = request.get_json()
        DATA_FILE = './jobs.json'
        
        # Create json file for the raw data
        os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)

        if os.path.exists(DATA_FILE):
            with open(DATA_FILE, 'r') as file:
                try:
                    jobs_list = json.load(file)
                except json.JSONDecodeError:
                    jobs_list = [] # Handle empty or corrupted files
        else:
            jobs_list = []

        jobs_list.append(data)

        with open(DATA_FILE, 'w') as file:
            json.dump(jobs_list, file, indent=4)

        #Create json file for the formatted json ready to upload
        formatted_string = map_form_data_to_gis_format(data)
        formatted_json = json.dumps(formatted_string) if not isinstance(formatted_string, str) else formatted_string

        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = f"job_{timestamp}.json"

        with open(filename, 'w') as file:
            json.dump(formatted_string, file, indent=4)

        with open("arcgis_apikey.txt", 'r', encoding='utf-8') as f:
            API_KEY = f.read()

        return Response(
            json.dumps({"message": "Job submitted successfully!"}),
            status=200,
            mimetype='application/json'
        )

    except Exception as e:
        print(f"Error: {e}")
        return Response(
            json.dumps({"error": str(e)}),
            status=500,
            mimetype='application/json'
        )

@app.route("/api/add-client", methods=["POST"])
def add_client():
    global cached_client_name_domain
    try:
        data = request.get_json()
        new_client = data.get("new_client", "")

        post_add_new_client_to_definition(new_client)

        # if successful, clear the cache so it does a fresh pull next time the clients are accessed
        cached_client_name_domain = None

        return json.dumps({"success": True, "new_client": new_client}), 200

    except Exception as e:
        print(f"Error: {e}")
        return json.dumps({"success": False, "error": str(e)}), 500
    
# Function adds a new definition to fieldmaps. For demo version, just writes to cached_clients
def post_add_new_client_to_definition(new_client):
    print(new_client)

    # Validate new_client input
    if not new_client:
        raise ValueError("Client name cannot be empty!")

    #fresh pull of clients so none are left out
    get_clients_from_domain()

    if not cached_client_name_domain:
        raise ValueError("CLIENTNAME field not found!")

    
    existing_codes = [cv["code"] for cv in cached_client_name_domain["domain"]["codedValues"]]
    if new_client in existing_codes:
        raise ValueError(f"Client '{new_client}' already exists in domain!")
    
    cached_client_name_domain["domain"]["codedValues"].append({"name": new_client, "code": new_client})

    #ordinarily create payload and submit post request
    '''payload = {
        "fields": [
            {
                "name":     cached_client_name_domain["name"],
                "type":     cached_client_name_domain["type"],
                "alias":    cached_client_name_domain["alias"],
                "sqlType":  cached_client_name_domain["sqlType"],
                "length":   cached_client_name_domain["length"],
                "nullable": cached_client_name_domain["nullable"],
                "editable": cached_client_name_domain["editable"],
                "visible":  cached_client_name_domain.get("visible", True),
                "domain":   domain
            }
        ]
    }

    #Submit request
    response = requests.post(
        "https://example.com/api/feature/updateDefinition",
        params={
            "f": "json",
            "token": API_KEY,
            "async": "true",
        },
        data={"updateDefinition": json.dumps(payload)}
    )

    data = response.json()

    # Validate ArcGIS response
    if "error" in data:
        raise ValueError(f"ArcGIS error: {data['error']}")

    print(data)
    return data
    '''


def map_form_data_to_gis_format(form_data):

    #Convert the raw date mm/dd/yy into epoch miliseconds - usable by arcgis
    raw_date = form_data.get("date", "")
 
    if raw_date:
        try:
            dt_obj = datetime.strptime(raw_date, "%m/%d/%y")
            job_creation_date = int(dt_obj.timestamp() * 1000)
        except ValueError:
            job_creation_date = ""
    else:
        job_creation_date = ""

    attributes = {
        "JOBNUMBER": form_data.get("job-number", ""),
        "JOBCREATIONDATE": job_creation_date,
        "PROJECTMANAGER": form_data.get("project-manager", ""),
        "PROJECTMANAGER2": form_data.get("project-manager-2", ""),
        "PROJECTTYPE": form_data.get("project-type", "").upper(),
        "PROPOSALNUMBER": form_data.get("proposal-number", ""),
        "JOBSITENAME": form_data.get("job-site-name", ""),
        "JOBLOCATIONADDRESS": form_data.get("address1", ""),
        "CITY": form_data.get("city", ""),
        "COUNTY": form_data.get("county", ""),
        "STATE": form_data.get("state", "").upper(),
        "SECTION": form_data.get("section", ""),
        "QSEC": form_data.get("qsec", ""),
        "TOWN": form_data.get("town", ""),
        "RANGE": form_data.get("range", ""),
        "TAXID": form_data.get("tax-id", ""),
        "SUBDIVISION": form_data.get("sub-condo", ""),
        "LOTS": form_data.get("lots-unit", ""),
        "CLIENTNAME": form_data.get("client-name", ""),
        "CLIENTCONTACT": form_data.get("client-contact", ""),
        "CLIENTADDRESS": form_data.get("client-address", ""),
        "CLIENTCITY": form_data.get("client-city", ""),
        "CLIENTSTATE": form_data.get("client-state", "").upper(),
        "CLIENTZIPCODE": form_data.get("client-zip", ""),
        "CLIENTCONTACTNUMBER": form_data.get("client-phone", ""),
        "CLIENTCELLNUMBER": form_data.get("client-cell", ""),
        "CLIENTEMAIL": form_data.get("client-email", "")
    }

    try:
        x_coord = float(form_data.get("long", 0))
        y_coord = float(form_data.get("lat", 0))
    except (ValueError, TypeError):
        x_coord, y_coord = 0.0, 0.0

    geometry = {
        "x": x_coord,
        "y": y_coord,
        "spatialReference": {
            "wkid": 4326
        }
    }

    return [
        {
            "attributes": attributes,
            "geometry": geometry
        }
    ]

@app.route("/api/clients", methods=["GET"])
def get_clients():
    global cached_client_name_domain

    # Return cache if available
    if cached_client_name_domain is not None:
        response_clients = sorted(set(
        entry["code"]
        for entry in cached_client_name_domain["domain"]["codedValues"]
        if entry.get("code")
        ))
        print("sending cache")
        return Response(json.dumps(response_clients), mimetype="application/json")
    
    #else, get clients
    return get_clients_from_domain()
    
#ordinarily pulls clients from the feature service domain. For demo purposes, pulls from static json file
def get_clients_from_domain():
    global cached_client_name_domain

    with open("static/options.json", "r") as f:
        options = json.load(f)

    response_clients = sorted(set(
        client["code"]
        for client in options["clients"]
        if client.get("code")
    ))

    cached_client_name_domain = {
        "name": "CLIENTNAME",
        "domain": {
            "codedValues": [{"name": c, "code": c} for c in response_clients]
        }
    }

    return Response(json.dumps(response_clients), mimetype="application/json")


if __name__ == "__main__":
    app.run(host="localHost", port=8000, debug=True)
