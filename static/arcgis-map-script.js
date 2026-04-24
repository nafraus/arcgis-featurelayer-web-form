let Graphic;
let markerSymbol;
let viewElement;
let PictureMarkerSymbol;
let customMapMarker;

async function initMap() {
    const config = await $arcgis.import("@arcgis/core/config.js");

    // Load the dropdowns
    loadProjectManagers();
    loadProjectTypes();
    loadParcelTypes();

    const response = await fetch("static/options.json");
    const data = await response.json();

    loadStates(data)

    let clientChoices = await loadClientName()

    //Client Name

    Graphic = await $arcgis.import("@arcgis/core/Graphic.js");
    markerSymbol = await $arcgis.import("@arcgis/core/symbols/SimpleMarkerSymbol.js");
    PictureMarkerSymbol = await $arcgis.import("@arcgis/core/symbols/PictureMarkerSymbol.js");

    customMapMarker = new PictureMarkerSymbol({
        url: "static/map-pin-svgrepo-com.svg",
        width: "64px",
        height: "64px",
        yoffset: "16px",
    })


    viewElement = document.querySelector("arcgis-map");
    

    const addressField = document.getElementById("address1");
    const cityField = document.getElementById("city");
    const stateField = document.getElementById("state");
    const countryField = document.getElementById("country");
    const postalField = document.getElementById("postcode");
    const countyField = document.getElementById("county");

    const submitButton = document.getElementById("form-submit-button");
    const jobForm = document.getElementById("job-form");
    const addClientLabel = document.getElementById("add-client-label")
    const closeClientModalButton = document.getElementById("close-add-client-modal")
    const postAddClientButton = document.getElementById("post-request-add-client-button")
    const closeClientModalButtonX = document.getElementById("close-add-client-modal-x")
    
    

    

    // 
    const LocatorSearchSource = await $arcgis.import("@arcgis/core/widgets/Search/LocatorSearchSource.js");

    await viewElement.viewOnReady();

    submitButton.addEventListener('click', async () => {
        console.log("submit")
        // When submitting starts
        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';

        const formData = new FormData(jobForm);
        const data = Object.fromEntries(formData.entries())

        //Send to flask - raw data
        try{
            const response = await fetch('/api/submit-form', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
            });

            if (response.ok) {
                alert('Job submitted successfully!');
                jobForm.reset();
            } else {
                alert('Error submitting form.');
            }
        } catch (error) {
            console.error('Submission failed:', error);
        }

        // When submitting finishes (in your success/error handler)
        submitButton.disabled = false;
        submitButton.textContent = 'Submit';
    });

    addClientLabel.addEventListener('click', () => addClient(clientChoices));
    closeClientModalButton.addEventListener('click', closeClientModal);
    closeClientModalButtonX.addEventListener('click', closeClientModal);
    postAddClientButton.addEventListener('click', () => postAddClient(clientChoices))

    //Configure the search widget
    const mapAddressSearchWidget = document.getElementById("map-address-search");
    
    //Creates a new search source that has all outfields
    const customSource = new LocatorSearchSource({
        url: "https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer",
        outFields: ["*"], 
        placeholder: "Search for an address",
    });
    mapAddressSearchWidget.sources = [customSource];
    
    //remove the default search source so only our custom one is used
    mapAddressSearchWidget.includeDefaultSourcesDisabled = true;

    const serviceUrl = "https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer";


    // LISTEN FOR SEARCH RESULTS
    mapAddressSearchWidget.addEventListener("arcgisSearchComplete", (evt) => {
        // The event contains a 'result' object with all the data

        console.log(evt.detail);
        const attributes = evt.detail.results[0].results[0].feature.attributes;
        
        try{
            addressField.value = attributes.StAddr;
            cityField.value = attributes.City;
            stateField.value = attributes.Region.toUpperCase();
            console.log(attributes.Region.toUpperCase())
            postalField.value = attributes.Postal;
            countyField.value = attributes.Subregion;
            countryField.value = attributes.Country;
            
            //Not from 
            let lat = evt.detail.results[0].results[0].feature.geometry.latitude;
            let long = evt.detail.results[0].results[0].feature.geometry.longitude;

            document.getElementById("lat").value = lat;
            document.getElementById("long").value = long;

            const searchResultCoordinate = {
                type: "point",
                longitude: long,
                latitude: lat
            };

            placeMapMarker(searchResultCoordinate);

            populateParcelInfo(lat, long)
        }
        catch (e){
            console.log("failed: " +e)
        }
    });

    viewElement.addEventListener("arcgisViewClick", async (evt) => {
        const params = { location: evt.detail.mapPoint };
        let pt = evt.detail.mapPoint;

        console.log(pt);

        placeMapMarker(pt);

        document.getElementById("lat").value = pt.latitude;
        document.getElementById("long").value = pt.longitude;

        populateParcelInfo(pt.latitude, pt.longitude);
    });

    const projectTypeSelector = document.getElementById('project-type');
    const otherContainer = document.getElementById('specify-container');
    const otherInput = document.getElementById('project-type-specify');

    projectTypeSelector.addEventListener('change', function() {
        if (this.value === "Other(Specify)") {
            otherContainer.style.display = 'block';
            otherInput.required = true; // Optional: make it mandatory if visible
            otherInput.focus();         // Better UX: jump cursor to the box
        } else {
            otherContainer.style.display = 'none';
            otherInput.required = false;
            otherInput.value = "";      // Clear it so old data isn't sent
        }

    });

    const clientAddressSearchWidget = document.getElementById("form-client-address-search");

    const clientCustomSource = new LocatorSearchSource({
        url: "https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer",
        outFields: ["*"], 
        placeholder: "Start Typing...",
    });

    clientAddressSearchWidget.sources = [clientCustomSource];
    clientAddressSearchWidget.includeDefaultSourcesDisabled = true;

    clientAddressSearchWidget.addEventListener("arcgisSearchComplete", (evt) => {
        // The event contains a 'result' object with all the data
        const attributes = evt.detail.results[0].results[0].feature.attributes;
        
        try{
            document.getElementById("client-address").value = attributes.StAddr;
            document.getElementById("client-city").value = attributes.City;
            document.getElementById("client-state").value = attributes.Region;
            document.getElementById("client-zip").value = attributes.Postal;
        }
        catch (e){
            console.log("failed: " +e)
        }
    });
}

async function populateParcelInfo(lat, long){
    
    const qsecField = document.getElementById('qsec');
    const sectionField = document.getElementById('section');
    const townField = document.getElementById('town');
    const rangeField = document.getElementById('range');

    qsecField.value = "...";
    sectionField.value = "...";
    townField.value = "...";
    rangeField.value = "...";
    
    
    try{
        let features;

        //Request flips x and y from lat/long to long/lat
        const response = await fetch("/api/parcel?x="+long.toString() + "&y=" +lat.toString())
            .then(res => res.json())
            .then(data => {
                features = data.features;
                console.log(data);
            })
            .catch(err => console.log(err));
        const attributes = features[0].attributes;

        let section =  Number(attributes.FRSTDIVNO);
        try{
            section = int(section);
        }catch{}

        let range = "";
        let range_no = attributes.RANGENO;
        let range_dir = attributes.RANGEDIR;

        if(range_no != null){
            try{
                range_no = Number(range_no)
            }
            catch{
                console.log("Range failed")
                range_no = range_no
            }

            range = `${range_no}${range_dir}`;
        }


        let town = "";
        let town_no = attributes.TWNSHPNO;
        let town_dir = attributes.TWNSHPDIR;

        if(town_no != null){
            try{
                town_no = Number(town_no)
            }
            catch{
                town_no = town_no
            }

            town = `${town_no}${town_dir}`;
        }

        let qsec = attributes.SECDIVNO

        //QSEC displayed as

        if(qsec.length == 4){
            qsec = qsec[2] + qsec[3];
        }

        qsecField.value = qsec;
        sectionField.value = section;
        townField.value = town;
        rangeField.value = range;
    }
    catch (e){
        console.log("Caught an exception: " +e);

        qsecField.value = "";
        sectionField.value = "";
        townField.value = "";
        rangeField.value = "";
    }
}

function placeMapMarker(mapPoint){
    const pointGraphic = new Graphic({
            geometry: mapPoint,
            symbol: customMapMarker
        });

        viewElement.graphics.removeAll();
        viewElement.graphics.add(pointGraphic);

        

        viewElement.openPopup({
            title: "Point Location",
            content: Math.round(mapPoint.longitude * 100000) / 100000 + ", " + Math.round(mapPoint.latitude * 100000) / 100000,
            location: mapPoint,
        });
}

async function loadProjectManagers() {
    const projectManagersField = document.getElementById("project-manager");
    const projectManagers2Field = document.getElementById("project-manager-2");

    try {
        const response = await fetch("static/options.json");
        const data = await response.json();

        // Reach into the "project-managers" array
        data["project-managers"].forEach(pm => {
            const opt = document.createElement("option");
            opt.value = pm["stored-value"]; 
            opt.textContent = pm.name; 
                        
            const opt2 = document.createElement("option");
            opt.value = pm["stored-value"]; 
            opt2.textContent = pm.name; 
            
            projectManagersField.appendChild(opt);
            projectManagers2Field.appendChild(opt2);
        });
    } catch (e) {
        console.error("Failed to load PMs:", e);
    }
}

async function loadProjectTypes() {
    const projectTypeField = document.getElementById("project-type");

    try {
        const response = await fetch("static/options.json");
        const data = await response.json();

        // Reach into the "project-managers" array
        data["project-types"].forEach(pt => {
            const opt = document.createElement("option");
            opt.value = pt["stored-value"]; 
            opt.textContent = pt.name; 
            
            projectTypeField.appendChild(opt);
        });
    } catch (e) {
        console.error("Failed to load Project types", e);
    }
}

async function loadParcelTypes() {
    const qsecTypeField = document.getElementById("qsec");
    const secTypeField = document.getElementById("section");
    const townTypeField = document.getElementById("town");
    const rangeTypeField = document.getElementById("range");

    try {
        const response = await fetch("static/options.json");
        const data = await response.json();

        // Reach into the "project-managers" array
        data["qsec"].forEach(entry => {
            const opt = document.createElement("option");
            opt.value = entry["stored-value"]; 
            opt.textContent = entry.name; 
            
            qsecTypeField.appendChild(opt);
        });
        data["section"].forEach(entry => {
            const opt = document.createElement("option");
            opt.value = entry["stored-value"]; 
            opt.textContent = entry.name; 
            
            secTypeField.appendChild(opt);
        });
        data["town"].forEach(entry => {
            const opt = document.createElement("option");
            opt.value = entry["stored-value"]; 
            opt.textContent = entry.name; 
            
            townTypeField.appendChild(opt);
        });
        data["range"].forEach(entry => {
            const opt = document.createElement("option");
            opt.value = entry["stored-value"]; 
            opt.textContent = entry.name; 
            
            rangeTypeField.appendChild(opt);
        });
    } catch (e) {
        console.error("Failed to load Project types", e);
    }
}

async function loadStates(data){
    const stateField = document.getElementById("state");

    try{
        data["states"].forEach(entry => {
            const opt = document.createElement("option");
            opt.value = entry["name"]; 
            opt.textContent = entry.name; 
            
            stateField.appendChild(opt);
        });
    } catch (e) {
        console.error("Failed to load State field", e);
    }  
}

async function loadClientName(){
    const response = await fetch("/api/clients");
    const clients = await response.json();
    console.log(clients)

    const clientSelect = document.getElementById("client-name");

    const choices = new Choices(clientSelect, {
        silent: false,
        items: [],
        choices: clients,
        renderChoiceLimit: 5,
        closeDropdownOnSelect: true,
        paste: true,
        searchEnabled: true,
        searchChoices: true,
        searchDisabledChoices: false,
        searchFloor: 1,
        searchResultLimit: 10,
        searchFields: ['label', 'value'],
        position: 'auto',
        resetScrollPosition: false,
        shouldSort: true,
        shouldSortItems: false,
        placeholder: true,
        placeholderValue: "Select...",
        loadingText: 'Loading...',
        noResultsText: 'No results found',
        noChoicesText: 'No choices to choose from',
        itemSelectText: 'Press to select',
        uniqueItemText: 'Only unique values can be added',
        customAddItemText: 'Only values matching specific conditions can be added',
        addItemText: (value, rawValue) => {
        return `Press Enter to add <b>"${value}"</b>`;
        },
        removeItemIconText: () => `Remove item`,
        removeItemLabelText: (value, rawValue) => `Remove item: ${value}`,
        maxItemText: (maxItemCount) => {
        return `Only ${maxItemCount} values can be added`;
        },
        valueComparer: (value1, value2) => {
        return value1 === value2;
        },
        classNames: {
        containerOuter: ['choices'],
        containerInner: ['choices__inner'],
        input: ['choices__input'],
        inputCloned: ['choices__input--cloned'],
        list: ['choices__list'],
        listItems: ['choices__list--multiple'],
        listSingle: ['choices__list--single'],
        listDropdown: ['choices__list--dropdown'],
        item: ['choices__item'],
        itemSelectable: ['choices__item--selectable'],
        itemDisabled: ['choices__item--disabled'],
        itemChoice: ['choices__item--choice'],
        description: ['choices__description'],
        placeholder: ['choices__placeholder'],
        group: ['choices__group'],
        groupHeading: ['choices__heading'],
        button: ['choices__button'],
        activeState: ['is-active'],
        focusState: ['is-focused'],
        openState: ['is-open'],
        disabledState: ['is-disabled'],
        highlightedState: ['is-highlighted'],
        selectedState: ['is-selected'],
        flippedState: ['is-flipped'],
        loadingState: ['is-loading'],
        invalidState: ['is-invalid'],
        notice: ['choices__notice'],
        addChoice: ['choices__item--selectable', 'add-choice'],
        noResults: ['has-no-results'],
        noChoices: ['has-no-choices'],
        },
        // Choices uses the great Fuse library for searching. You
        // can find more options here: https://fusejs.io/api/options.html
        fuseOptions: {
        includeScore: true
        },
        labelId: '',
        callbackOnInit: null,
        callbackOnCreateTemplates: null,
        appendGroupInSearch: false,
    });

    //Sets the dropdown text to Select...
    choices.containerInner.element.querySelector('[data-value=""]').textContent = 'Select...';

    return choices;
}

async function addClient(clientChoices){
    document.getElementById("add-client-modal").showModal();

    console.log(clientChoices)
    
    if (!clientChoices || !clientChoices.input || !clientChoices.input.element) return;
    else document.getElementById("new-client-text-field").value = clientChoices.input.element.value;
}

async function closeClientModal(){
    document.getElementById("add-client-modal").close();
}

async function postAddClient(clientChoices){
    const new_client_name = document.getElementById("new-client-text-field").value;

    console.log("Adding Client: "+new_client_name);

    //Add new client to dropdown, and select it
    clientChoices.setChoices([{
        value: new_client_name,
        label: new_client_name,
        selected: true
    }], 'value', 'label', false);


     try{
            const response = await fetch('/api/add-client', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                "new_client": new_client_name
                }),
            });

            if (response.ok) {
                alert('Client Added');
            } else {
                alert('Error Adding.');
            }
        } catch (error) {
            console.error('Submission failed:', error);
        }

    closeClientModal();
}

// Start the logic
initMap();