// This sample uses the Places Autocomplete widget to:
// 1. Help the user select a place
// 2. Retrieve the address components associated with that place
// 3. Populate the form fields with those address components.
// This sample requires the Places library, Maps JavaScript API.
let placeAutocomplete;
let address1Field;
let address2Field;
let postalField;
async function initAutocomplete() {
    address1Field = document.querySelector('#address1');
    address2Field = document.querySelector('#address2');
    postalField = document.querySelector('#postcode');
    const saveButton = document.querySelector('.my-button');
}
async function fillInAddress(placePrediction) {
    // The placePrediction object does not have all the details needed
    // for the form, so we'll call fetchFields to get the place details.
    const { Place } = (await google.maps.importLibrary('places'));
    const place = placePrediction.toPlace();
    await place.fetchFields({ fields: ['addressComponents'] });
    let address1 = '';
    let postcode = '';
    if (!place.addressComponents) {
        return;
    }
    // Populate form fields with address component data.
    // The field is only updated if the types array includes
    // the specified type-value.
    for (const component of place.addressComponents) {
        if (component.types.includes('street_address')) {
            address1 = `${component.longText} ${address1}`;
        }
        if (component.types.includes('street_number')) {
            address1 = `${component.longText} ${address1}`;
        }
        if (component.types.includes('route')) {
            address1 += component.shortText;
        }
        if (component.types.includes('postal_code')) {
            postcode = `${component.longText}${postcode}`;
        }
        if (component.types.includes('postal_code_suffix')) {
            postcode = `${postcode}-${component.longText}`;
        }
        if (component.types.includes('locality')) {
            document.querySelector('#locality').value =
                component.longText;
        }
        if (component.types.includes('administrative_area_level_1')) {
            document.querySelector('#state').value =
                component.shortText;
        }
        if (component.types.includes('country')) {
            document.querySelector('#country').value =
                component.longText;
        }
    }

    await place.fetchFields({ fields: ['location'] });
    let lat = place.location.lat();
    let long = place.location.lng();

    console.log(lat)

    document.querySelector('#lat').value = lat;
    document.querySelector('#long').value = long;

    const PLSS_URL = "https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer/3/query"
    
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

        let section = attributes.FRSTDIVNO;
        let range = attributes.RANGENO + attributes.RANGEDIR;
        let town = attributes.TWNSHPNO + attributes.TWNSHPDIR;
        let qsec = attributes.SECDIVNO

        //QSEC displayed as

        if(qsec.length == 4){
            qsec = qsec[2] + qsec[3];
        }

        document.querySelector('#qsec').value = qsec;
        document.querySelector('#section').value = section;
        document.querySelector('#range').value = range;
        document.querySelector('#town').value = town;
    }
    catch (e){
        console.log("Caught an exception: " +e);
    }
    address1Field.value = address1;
    postalField.value = postcode;
    // After filling the form with address components from the Autocomplete
    // prediction, set cursor focus on the second address line to encourage
    // entry of subpremise information such as apartment, unit, or floor number.
    address2Field.focus();
}
initAutocomplete();